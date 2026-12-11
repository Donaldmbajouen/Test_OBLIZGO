import json

import pytest

from app.config import Settings
from app.loader import load_aliases, load_dataset, normalize_client_name
from tests.helpers import make_dataset, tx


# --- Règle 5 : identité client -------------------------------------------------------------

def test_prefix_is_removed():
    assert normalize_client_name("68 - DINOSAT") == normalize_client_name("DINOSAT") == "DINOSAT"


@pytest.mark.parametrize("raw", ["68-DINOSAT", "  68  -  dinosat  ", "007 - Dinosat"])
def test_prefix_variants_give_same_client(raw):
    assert normalize_client_name(raw) == "DINOSAT"


def test_multiple_spaces_are_collapsed():
    assert normalize_client_name("TELECAM  CABLE") == "TELECAM CABLE"


def test_case_is_ignored():
    assert normalize_client_name("Mbappe Cable") == "MBAPPE CABLE"


def test_purely_numeric_name_is_not_merged_with_prefixed_name():
    assert normalize_client_name("37") == "37"
    assert normalize_client_name("37 - MEGAHERTZ") == "MEGAHERTZ"
    assert normalize_client_name("37") != normalize_client_name("37 - MEGAHERTZ")


def test_alias_is_applied_after_normalization():
    dataset = make_dataset(
        [
            tx("YABSERCIVES", 100, "2026-12-01 10:00:00"),
            tx("12 - yabsercives", 50, "2026-12-01 11:00:00"),
            tx("YAB SERVICES", 10, "2026-12-01 12:00:00"),
        ],
        aliases={"YABSERCIVES": "YAB SERVICES"},
    )
    assert set(dataset.transactions["client"]) == {"YAB SERVICES"}


def test_without_alias_names_stay_separate():
    dataset = make_dataset([tx("YABSERCIVES", 1, "2026-12-01 10:00:00"), tx("YAB SERVICES", 1, "2026-12-01 10:00:00")])
    assert set(dataset.transactions["client"]) == {"YABSERCIVES", "YAB SERVICES"}


def test_load_aliases_missing_file_means_no_alias(tmp_path):
    assert load_aliases(str(tmp_path / "nope.json")) == {}


def test_load_aliases_normalizes_keys_and_values(tmp_path):
    file = tmp_path / "aliases.json"
    file.write_text(json.dumps({"yabsercives": "yab  services"}), encoding="utf-8")
    assert load_aliases(str(file)) == {"YABSERCIVES": "YAB SERVICES"}


def test_load_aliases_invalid_json_raises(tmp_path):
    file = tmp_path / "aliases.json"
    file.write_text("pas du json", encoding="utf-8")
    with pytest.raises(ValueError):
        load_aliases(str(file))


# --- Règles 1 et 2 : dédoublonnage et statuts ----------------------------------------------

def test_duplicate_object_id_is_counted_once_as_success():
    rows = [
        tx("A", 100, "2026-12-01 10:00:00", object_id="X", status="FAILED"),
        tx("A", 100, "2026-12-01 10:00:05", object_id="X", status="Success"),
        tx("B", 70, "2026-12-01 11:00:00", object_id="Y", status="Success"),
    ]
    dataset = make_dataset(rows)
    assert dataset.raw_rows == 3
    assert dataset.duplicates_removed == 1
    assert dataset.success_count == 2
    assert dataset.transactions["amount"].sum() == 170


def test_duplicate_without_success_keeps_one_row_and_is_not_counted():
    rows = [
        tx("A", 100, "2026-12-01 10:00:00", object_id="X", status="APIError"),
        tx("A", 100, "2026-12-01 10:00:01", object_id="X", status="FAILED"),
    ]
    dataset = make_dataset(rows)
    assert dataset.duplicates_removed == 1
    assert dataset.success_count == 0


def test_success_listed_first_or_last_gives_same_result():
    success_first = [
        tx("A", 100, "2026-12-01 10:00:00", object_id="X", status="Success"),
        tx("A", 100, "2026-12-01 10:00:05", object_id="X", status="FAILED"),
    ]
    assert make_dataset(success_first).success_count == 1
    assert make_dataset(success_first[::-1]).success_count == 1


@pytest.mark.parametrize("status", ["FAILED", "Dropped", "APIError", "CANCELLED", "RequestException",
                                    "CREATED", "WaitingForPIN", "Simulated", None])
def test_only_success_status_is_kept(status):
    rows = [tx("A", 100, "2026-12-01 10:00:00", status=status), tx("A", 50, "2026-12-01 10:00:00")]
    dataset = make_dataset(rows)
    assert dataset.success_count == 1
    assert dataset.transactions["amount"].tolist() == [50]


# --- Règle 3 : dates -----------------------------------------------------------------------

def test_created_on_accepts_mixed_precision_and_is_localized_in_douala():
    rows = [
        tx("A", 1, "2026-12-01 10:00:00"),
        tx("A", 1, "2026-12-01 10:00:00.123456"),
    ]
    dataset = make_dataset(rows)
    assert str(dataset.transactions["created_on"].dt.tz) == "Africa/Douala"
    assert dataset.transactions["created_on"].iloc[0].utcoffset().total_seconds() == 3600  # UTC+1


def test_coverage_uses_all_statuses():
    rows = [
        tx("A", 1, "2026-12-01 10:00:00", status="FAILED"),
        tx("A", 1, "2026-12-05 18:30:00"),
    ]
    dataset = make_dataset(rows)
    assert dataset.coverage_start.replace(tzinfo=None).isoformat() == "2026-12-01T10:00:00"
    assert dataset.coverage_end.replace(tzinfo=None).isoformat() == "2026-12-05T18:30:00"
    assert dataset.coverage_start.tzinfo is not None


# --- Chargement du fichier -----------------------------------------------------------------

CSV_HEADER = "id;service_id;type;wallet;username;phone;amount;fees;object_id;status;created_on;processed_on"


def write_csv(path, lines):
    # utf-8-sig : écrit le BOM comme le vrai fichier
    path.write_text("\n".join([CSV_HEADER, *lines]) + "\n", encoding="utf-8-sig")


def test_load_dataset_reads_semicolon_csv_with_bom(tmp_path):
    csv = tmp_path / "t.csv"
    write_csv(csv, [
        '1;s;CashOut;mtn-momo;68 - DINOSAT;677;3000;"0";o1;Success;2026-12-01 10:00:00;',
        '2;s;CashOut;mtn-momo;DINOSAT;677;2000;"0";o2;Success;2026-12-01 11:00:00.5;',
        '3;s;CashOut;mtn-momo;DINOSAT;677;999;"0";o3;FAILED;2026-12-01 12:00:00;',
    ])
    settings = Settings(data_path=str(csv), aliases_path=str(tmp_path / "none.json"))
    dataset = load_dataset(settings)
    assert dataset.loaded and dataset.error is None
    assert dataset.raw_rows == 3
    assert dataset.success_count == 2
    assert set(dataset.transactions["client"]) == {"DINOSAT"}
    assert list(dataset.transactions.columns) == [
        "id", "object_id", "service_id", "wallet", "username", "amount", "status", "created_on", "client",
    ]
    assert dataset.load_seconds is not None


def test_load_dataset_missing_file_does_not_raise(tmp_path):
    dataset = load_dataset(Settings(data_path=str(tmp_path / "absent.csv")))
    assert not dataset.loaded
    assert "introuvable" in dataset.error


def test_load_dataset_unreadable_file_does_not_raise(tmp_path):
    csv = tmp_path / "bad.csv"
    csv.write_text("colonne_inconnue;autre\n1;2\n", encoding="utf-8")
    dataset = load_dataset(Settings(data_path=str(csv)))
    assert not dataset.loaded
    assert "illisible" in dataset.error


# --- Règle 8 : tentatives conclusives (taux de succès) ----------------------------------------

@pytest.mark.parametrize("status", ["Simulated", "CREATED", "WaitingForPIN", "INITIATED", None])
def test_non_conclusive_statuses_are_not_attempts(status):
    dataset = make_dataset([tx("A", 100, "2026-12-01 10:00:00", status=status)])
    assert len(dataset.attempts) == 0


@pytest.mark.parametrize("status", ["Success", "FAILED", "Dropped", "APIError", "CANCELLED", "RequestException"])
def test_conclusive_statuses_are_attempts(status):
    dataset = make_dataset([tx("A", 100, "2026-12-01 10:00:00", status=status)])
    assert len(dataset.attempts) == 1
    assert dataset.attempts["client"].iloc[0] == "A"


def test_attempts_use_normalized_client_and_dedup():
    rows = [
        tx("68 - DINOSAT", 100, "2026-12-01 10:00:00", object_id="X", status="FAILED"),
        tx("68 - DINOSAT", 100, "2026-12-01 10:00:05", object_id="X", status="Success"),  # même demande : 1 tentative
        tx("DINOSAT", 100, "2026-12-01 11:00:00", status="Dropped"),
    ]
    dataset = make_dataset(rows)
    assert list(dataset.attempts["client"]) == ["DINOSAT", "DINOSAT"]


def test_load_dataset_header_only_csv_gives_an_empty_but_loaded_dataset(tmp_path):
    csv = tmp_path / "vide.csv"
    write_csv(csv, [])
    dataset = load_dataset(Settings(data_path=str(csv), aliases_path=str(tmp_path / "none.json")))
    assert dataset.loaded
    assert dataset.success_count == 0
    assert dataset.coverage_start is None and dataset.coverage_end is None


def test_load_dataset_non_numeric_amount_is_reported_as_unreadable(tmp_path):
    csv = tmp_path / "t.csv"
    write_csv(csv, ['1;s;CashOut;mtn-momo;A;677;abc;"0";o1;Success;2026-12-01 10:00:00;'])
    dataset = load_dataset(Settings(data_path=str(csv), aliases_path=str(tmp_path / "none.json")))
    assert not dataset.loaded
    assert "illisible" in dataset.error


def test_load_dataset_invalid_aliases_file_is_reported(tmp_path):
    csv = tmp_path / "t.csv"
    write_csv(csv, ['1;s;CashOut;mtn-momo;A;677;100;"0";o1;Success;2026-12-01 10:00:00;'])
    aliases = tmp_path / "aliases.json"
    aliases.write_text("[1, 2]", encoding="utf-8")  # une liste au lieu d'un objet
    dataset = load_dataset(Settings(data_path=str(csv), aliases_path=str(aliases)))
    assert not dataset.loaded
    assert "alias" in dataset.error.lower()


def test_load_dataset_applies_aliases_file(tmp_path):
    csv = tmp_path / "t.csv"
    write_csv(csv, ['1;s;CashOut;mtn-momo;YABSERCIVES;677;100;"0";o1;Success;2026-12-01 10:00:00;'])
    aliases = tmp_path / "aliases.json"
    aliases.write_text(json.dumps({"YABSERCIVES": "YAB SERVICES"}), encoding="utf-8")
    dataset = load_dataset(Settings(data_path=str(csv), aliases_path=str(aliases)))
    assert set(dataset.transactions["client"]) == {"YAB SERVICES"}
