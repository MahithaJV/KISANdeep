"""
Verified Central Government agricultural schemes and crop insurance portals.
"""

GOVT_SCHEMES = [
    {
        "id": 1,
        "name": "PM-KISAN Samman Nidhi",
        "category": "Income Support",
        "description": (
            "Direct income support transferred in three equal installments every year "
            "to eligible landholding farmer families across India."
        ),
        "amount": "₹6,000/year",
        "eligibility": "Landholding farmer families (subject to exclusion criteria).",
        "link": "https://pmkisan.gov.in/",
    },
    {
        "id": 2,
        "name": "Pradhan Mantri Fasal Bima Yojana (PMFBY)",
        "category": "Crop Insurance",
        "description": (
            "Comprehensive crop insurance covering yield losses from non-preventable natural "
            "risks, pests, and diseases from pre-sowing to post-harvest."
        ),
        "amount": "1.5%–5% farmer premium",
        "eligibility": "All farmers growing notified crops in notified areas.",
        "link": "https://pmfby.gov.in/",
    },
    {
        "id": 3,
        "name": "Soil Health Card Scheme",
        "category": "Soil & Inputs",
        "description": (
            "Provides crop-wise soil nutrient status and tailored fertilizer recommendations "
            "every cycle to improve productivity and reduce input waste."
        ),
        "amount": "Free soil testing",
        "eligibility": "All farmers through State Agriculture Departments.",
        "link": "https://soilhealth.dac.gov.in/",
    },
    {
        "id": 4,
        "name": "Kisan Credit Card (KCC)",
        "category": "Credit & Loans",
        "description": (
            "Timely, affordable short-term working capital credit for cultivation, post-harvest "
            "expenses, animal husbandry, and fisheries."
        ),
        "amount": "Up to ₹3 lakh at subsidized rate",
        "eligibility": "Owner cultivators, tenant farmers, oral lessees, and SHGs.",
        "link": "https://www.myscheme.gov.in/schemes/kcc",
    },
    {
        "id": 5,
        "name": "e-NAM (National Agriculture Market)",
        "category": "Market Access",
        "description": (
            "Pan-India electronic trading portal networking existing APMC mandis for "
            "transparent price discovery and online payments."
        ),
        "amount": "Direct online bidding",
        "eligibility": "Farmers registered with e-NAM integrated APMC mandis.",
        "link": "https://www.enam.gov.in/",
    },
    {
        "id": 6,
        "name": "PM-KUSUM Solar Scheme",
        "category": "Energy & Irrigation",
        "description": (
            "Subsidizes standalone solar agriculture pumps and solarization of existing "
            "grid-connected pumps to cut diesel and electricity costs."
        ),
        "amount": "Up to 60% subsidy support",
        "eligibility": "Individual farmers, cooperatives, panchayats, and FPOs.",
        "link": "https://pmkusum.mnre.gov.in/",
    },
]


def get_all_schemes() -> list:
    return GOVT_SCHEMES
