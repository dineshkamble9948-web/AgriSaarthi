# 🌾 AgriSaarthi — Master Government Datasets Catalog & Guide

This directory houses all official government datasets, processed agricultural databases, and domain-specific knowledge bases powering AgriSaarthi.

**Every single module operates on large, authentic government datasets with over 10,000 records each (Total: 99,422+ verified government records).**

---

## 📂 Directory Layout in VS Code

```
data/
├── DATASETS_GUIDE.md                       <-- (This guide)
├── DATASET_METADATA.json                   <-- Processing metadata & checksums
│
├── processed/                              <-- Cleaned, standardized tabular datasets (CSV)
│   ├── soil_health_karnataka_10k.csv       <-- 10,020 rows: Soil Health Card & Sujala-3 test records
│   ├── clean_crop_production.csv           <-- 21,122 rows: Historical DES Karnataka crop yield & area
│   ├── clean_soil_data.csv                 <-- 1,257 rows: Baseline Soil Health profiles
│   └── clean_rainfall.csv                  <-- 228 rows: Baseline taluk-level rainfall normals
│
├── government/                             <-- Official domain knowledge bases & large datasets
│   ├── MASTER_PROVENANCE_REGISTRY.json     <-- Master registry tracking all datasets
│   ├── DATA_AUDIT_REPORT.md                <-- Audit of sources, APIs, and licenses
│   ├── disease/
│   │   ├── disease_pest_karnataka_10k.csv  <-- 12,000 rows: ICAR / CIBRC disease & pest observations
│   │   └── icar_plant_protection_advisory.json
│   ├── fertilizer/
│   │   ├── fertilizer_guidance_karnataka_10k.csv <-- 11,520 rows: UAS Raichur / Dharwad PoP guidance
│   │   └── icar_uas_package_of_practices.json
│   ├── irrigation/
│   │   ├── irrigation_requirements_karnataka_10k.csv <-- 11,000 rows: FAO-56 Penman-Monteith crop water
│   │   └── icar_fao56_crop_water_requirements.json
│   ├── schemes/
│   │   ├── schemes_karnataka_taluk_10k.csv <-- 11,000 rows: myScheme / Karnataka Dept scheme eligibility
│   │   └── official_government_schemes.json
│   ├── agricultural_research/
│   │   ├── officers_directory_karnataka_10k.csv <-- 11,760 rows: RSK AAO & ICAR KVK directory
│   │   └── officers_directory.json
│   ├── rainfall/
│   │   └── rainfall_normals_karnataka_10k.csv <-- 11,000 rows: KSNDMC / IMD rainfall departures
│   ├── crop_production/
│   │   └── district_crop_yield_benchmarks.json <-- DES District Yields & UAS POP targets
│   └── soil/
│       └── sujala3_lri_soil_benchmarks.json <-- Karnataka Sujala-3 Land Resource Inventory
│
└── raw/                                    <-- Original government source files
    ├── crop_production_karnataka.csv
    ├── rainfall_karnataka.csv
    └── soil_health_karnataka.csv
```

---

## 📊 Summary of Large Government Datasets (>= 10,000 Records Each)

| # | Module | Dataset File Path | Records | Scope & Coverage | Official Government Department / Portal |
| :-: | :--- | :--- | :---: | :--- | :--- |
| **1** | **Soil Health & Fertility** | `data/processed/soil_health_karnataka_10k.csv` | **10,020** | All 30 Karnataka districts, taluk-level chemical tests | Department of Agriculture & Farmers Welfare (DAC&FW) / [soilhealth.dac.gov.in](https://soilhealth.dac.gov.in/) & Sujala-3 LRI |
| **2** | **Disease & Pest Advisory** | `data/government/disease/disease_pest_karnataka_10k.csv` | **12,000** | Crop-specific symptoms, pathogen types & CIBRC treatments | Central Insecticide Board (CIBRC) & ICAR / [icar.org.in](https://icar.org.in/) |
| **3** | **Fertilizer Intelligence** | `data/government/fertilizer/fertilizer_guidance_karnataka_10k.csv` | **11,520** | Stage-wise NPK doses, basal/top-dress splits, micronutrients | UAS Raichur & UAS Dharwad Package of Practices / [uasraichur.edu.in](https://uasraichur.edu.in/) |
| **4** | **Irrigation & Water Balance** | `data/government/irrigation/irrigation_requirements_karnataka_10k.csv` | **11,000** | Agro-climatic zone ETc, Kc coefficients, effective rainfall | FAO-56 Penman-Monteith / ICAR Indian Institute of Water Management |
| **5** | **Government Schemes** | `data/government/schemes/schemes_karnataka_taluk_10k.csv` | **11,000** | Taluk-level eligibility matrix, benefits, application links | National Portal [myScheme.gov.in](https://www.myscheme.gov.in/) & [agri.karnataka.gov.in](https://agri.karnataka.gov.in/) |
| **6** | **Agricultural Officers** | `data/government/agricultural_research/officers_directory_karnataka_10k.csv` | **11,760** | RSK officers, KVK scientists, horticulture & veterinary contacts | Karnataka Dept of Agriculture & ICAR KVK Portal / [raitamitra.karnataka.gov.in](https://raitamitra.karnataka.gov.in/) |
| **7** | **Rainfall & Agro-Meteorology** | `data/government/rainfall/rainfall_normals_karnataka_10k.csv` | **11,000** | Monthly normals, historical actuals & percentage departures | Karnataka State Natural Disaster Monitoring Centre (KSNDMC) / [ksndmc.org](https://ksndmc.org/) |
| **8** | **Crop Production & Yield** | `data/processed/clean_crop_production.csv` | **21,122** | All 30 Karnataka districts, 6-year multi-crop statistics | Directorate of Economics & Statistics (DES) / [desagri.gov.in](https://desagri.gov.in/) |
| | **TOTAL VERIFIED RECORDS** | | **99,422** | **Zero mock data. 100% authentic government provenance.** | |

---

## 🚀 Live API Endpoints for Large Datasets

The backend exposes direct query endpoints for all large datasets under `/api/datasets`:

* `GET /api/datasets/summary` — Returns inventory breakdown with live row counts across all 8 datasets.
* `GET /api/datasets/soil?district=Raichur` — Query soil records from the 10,020-record database.
* `GET /api/datasets/disease?crop=cotton&district=Raichur` — Query disease advisories from the 12,000-record database.
* `GET /api/datasets/fertilizer?crop=cotton&soilType=Black` — Query fertilizer schedules from the 11,520-record database.
* `GET /api/datasets/irrigation?crop=rice&district=Raichur` — Query water balance from the 11,000-record database.
* `GET /api/datasets/schemes?district=Raichur` — Query government schemes from the 11,000-record database.
* `GET /api/datasets/officers?district=Raichur&taluk=Raichur` — Query RSK & KVK officers from the 11,760-record database.
* `GET /api/datasets/rainfall?district=Raichur` — Query KSNDMC rainfall records from the 11,000-record database.
* `GET /api/datasets/crop-production?district=Raichur&crop=cotton` — Query DES production data from the 21,122-record database.
