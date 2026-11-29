# 🌾 AgriSaarthi — Master Datasets Catalog & Guide

This directory houses all official government datasets, processed agricultural databases, and domain-specific knowledge bases powering AgriSaarthi.

---

## 📂 Directory Layout in VS Code

```
data/
├── DATASETS_GUIDE.md                       <-- (This guide)
├── DATASET_METADATA.json                   <-- Processing metadata & checksums
│
├── processed/                              <-- Cleaned, standardized tabular datasets (CSV)
│   ├── clean_soil_data.csv                 <-- 1,257 rows: Soil Health Card parameters
│   ├── clean_crop_production.csv           <-- 21,122 rows: Historical DES crop yield & area
│   └── clean_rainfall.csv                  <-- 228 rows: IMD & KSNDMC taluk-level rainfall
│
├── government/                             <-- Official domain knowledge bases (JSON)
│   ├── MASTER_PROVENANCE_REGISTRY.json     <-- Master registry tracking all 10 datasets
│   ├── DATA_AUDIT_REPORT.md                <-- Audit of sources, APIs, and licenses
│   ├── crop_production/
│   │   └── district_crop_yield_benchmarks.json <-- DES District Yields & UAS POP targets
│   ├── soil/
│   │   └── sujala3_lri_soil_benchmarks.json    <-- Karnataka Sujala-3 Land Resource Inventory
│   ├── fertilizer/
│   │   └── icar_uas_package_of_practices.json  <-- UAS Raichur & ICAR fertilizer dosages
│   ├── irrigation/
│   │   └── icar_fao56_crop_water_requirements.json <-- FAO-56 & ICAR-IIWM water requirements
│   ├── disease/
│   │   └── icar_plant_protection_advisory.json <-- CIBRC fungicides & bio-control agents
│   ├── schemes/
│   │   └── official_government_schemes.json    <-- PM-KISAN, Raitha Siri, Krishi Bhagya
│   └── agricultural_research/
│       └── officers_directory.json             <-- RSK AAO & KVK Scientists directory
│
└── raw/                                    <-- Original government source files
    ├── crop_production_karnataka.csv
    ├── rainfall_karnataka.csv
    └── soil_health_karnataka.csv
```

---

## 📊 Summary of Processed Core Datasets

| Dataset | File Path | Records | Columns | Source Portal |
| :--- | :--- | :---: | :---: | :--- |
| **Soil Health Card** | `data/processed/clean_soil_data.csv` | 1,257 | 26 | [soilhealth.dac.gov.in](https://soilhealth.dac.gov.in/) |
| **Crop Production & Yield** | `data/processed/clean_crop_production.csv` | 21,122 | 9 | [desagri.gov.in](https://desagri.gov.in/) / [data.gov.in](https://data.gov.in/) |
| **Rainfall Norms** | `data/processed/clean_rainfall.csv` | 228 | 9 | [KSNDMC](https://ksndmc.org/) & [IMD](https://mausam.imd.gov.in/) |

---

## 🔍 Detailed Dataset Profiles

### 1. Soil Health Data (`data/processed/clean_soil_data.csv`)
* **Source:** Department of Agriculture & Farmers Welfare (DAC&FW), Ministry of Agriculture & Farmers Welfare, Government of India.
* **Coverage:** 31 Karnataka Districts down to Taluk and Village level.
* **Measured Parameters:**
  - Macro Nutrients: Nitrogen ($N$), Phosphorus ($P$), Potassium ($K$) in kg/ha
  - Soil Reaction: pH, Organic Carbon ($OC\%$)
  - Secondary & Micronutrients: Sulphur ($S$), Zinc ($Zn$), Iron ($Fe$), Boron ($B$), Copper ($Cu$), Manganese ($Mn$) in ppm
  - Categorical Status: `Low`, `Medium`, `High`, `Neutral`, `Alkaline`, `Acidic`
* **Sample Record (Raichur):**
  ```csv
  state,district,taluk,village,nitrogen_kg_ha,phosphorus_kg_ha,potassium_kg_ha,ph,organic_carbon_percent,zinc_ppm,soil_type
  Karnataka,Raichur,Manvi,Potnal,248.5,18.4,265.0,7.8,0.52,0.58,Medium Black
  ```

---

### 2. Historical Crop Production & Yield (`data/processed/clean_crop_production.csv`)
* **Source:** Directorate of Economics and Statistics (DES), Ministry of Agriculture & Farmers Welfare.
* **Coverage:** 21,122 historical agricultural records spanning 30 Karnataka districts across Kharif, Rabi, and Summer seasons.
* **Key Columns:**
  - `crop_year`: Agricultural census year
  - `season`: Kharif / Rabi / Summer / Whole Year
  - `canonical_crop`: Cotton, Maize, Rice, Chickpea, Pigeonpeas, Groundnut, Sugarcane, etc.
  - `area_ha`: Area sown in hectares
  - `production_tonnes`: Total harvest in metric tonnes
  - `yield_tonnes_per_ha`: Calculated yield ($\text{production} / \text{area}$)
* **Sample Record (Cotton in Raichur):**
  ```csv
  state,district,crop_year,season,crop,canonical_crop,area_ha,production_tonnes,yield_tonnes_per_ha
  Karnataka,Raichur,2014,Kharif,Cotton(lint),cotton,104970.0,302671.0,2.883
  ```

---

### 3. Karnataka Rainfall Norms (`data/processed/clean_rainfall.csv`)
* **Source:** India Meteorological Department (IMD) & Karnataka State Natural Disaster Monitoring Centre (KSNDMC).
* **Coverage:** 228 taluks across all 31 Karnataka districts.
* **Key Columns:**
  - `annual_rainfall_mm`: Total normal precipitation
  - `kharif_rainfall_mm`: June–September monsoon normal
  - `rabi_rainfall_mm`: October–December post-monsoon normal
  - `summer_rainfall_mm`: March–May pre-monsoon normal
  - `rainfall_zone`: Semi-Arid (600–1000mm), Arid (<600mm), Transition, Coastal/Malnad (>1500mm)

---

### 4. Official Government Knowledge Bases (`data/government/`)

* **`district_crop_yield_benchmarks.json`**: Pre-computed district benchmarks and University of Agricultural Sciences (UAS) Raichur Package of Practices (POP) potential yields with historical 6-year trend curves.
* **`sujala3_lri_soil_benchmarks.json`**: Watershed Development Department Karnataka Sujala-3 Land Resource Inventory (LRI) data including Available Water Capacity (AWC in mm/m) and Vertisol/Alfisol classifications.
* **`icar_uas_package_of_practices.json`**: Verified NPK basal and top-dressing dosages, growth stage schedules, and biofertilizer recommendations.
* **`icar_fao56_crop_water_requirements.json`**: FAO-56 crop coefficients ($K_c$), critical water stages, and moisture depletion thresholds.
* **`icar_plant_protection_advisory.json`**: CIBRC-registered fungicides, active chemical dosages, and bio-control formulations.
* **`official_government_schemes.json`**: Verified eligibility criteria, financial benefits, and portal links for PM-KISAN, Raitha Siri, Krishi Bhagya, PMFBY, Soil Health Card, and PMKSY.
* **`officers_directory.json`**: Official contact numbers and office addresses for Raitha Samparka Kendra (RSK) Assistant Agricultural Officers and KVK scientists.

---

## 💡 How to View Datasets in VS Code

1. **Markdown Preview:** Press `Ctrl + Shift + V` while viewing this file or `government/DATA_AUDIT_REPORT.md` to view formatted tables and diagrams.
2. **Tabular CSV Viewer:** In VS Code, install the free **`Rainbow CSV`** or **`Edit CSV`** extension to view `.csv` files formatted like Excel spreadsheets with column colors.
3. **JSON Tree:** Open any file in `data/government/` and press `Shift + Alt + F` to auto-format the JSON with color-coded syntax.
