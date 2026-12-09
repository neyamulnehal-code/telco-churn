# Telco customer churn

One self-contained project: a Kaggle notebook and a website that shows its results. The site is plain HTML, CSS and JavaScript; charts are drawn in the browser from the notebook's output files.

```
docs/       the website (GitHub Pages serves this folder)
notebook/   the Kaggle notebook
```

## What the page can do
- Filter by contract, internet service and payment method, and set the churn-risk threshold. The headline count, summary line, call list, bars and risk split all update.
- Sort the call list by risk, monthly charge or expected loss, choose how many rows to show, and download the whole flagged list as CSV.
- Group the churn-rate bars by contract, tenure, internet service or payment method.
- Set how many customers the team can call and see how many real churners that list reaches, against a random list of the same size.
- Pick an accent color (the choice is remembered in the visitor's browser).

All of this runs in the visitor's browser from `docs/data/site_churn_customers.csv`. No server is needed.

## 1. Run the notebook on Kaggle
- Import `notebook/01_telco_churn_sql_risk.ipynb`.
- Add the dataset with *Add Input*: Kaggle `blastchar/telco-customer-churn` (search "Telco Customer Churn").
- Internet: **off** (Session options).
- *Save Version > Save and Run All*, read the printed findings, then download the output.

## 2. Copy the output into `docs/data/`
- `site_churn_by_contract.csv`
- `site_churn_by_tenure.csv`
- `site_churn_customers.csv`
- `site_top_segments.csv`
- `findings_1.txt`

## 3. Test on your computer
```
cd docs
python -m http.server 8000
```
Open http://localhost:8000. (Opening `index.html` directly will not work, because browsers block file loading.)

## 4. Edit `docs/config.js`
Set your name, the GitHub link and the Kaggle notebook link (they appear in the page header). Then push to the GitHub account you want:
```
git init -b main
git add . && git commit -m "Telco customer churn"
git remote add origin https://OTHER_USER@github.com/OTHER_USER/REPO.git
git push -u origin main
```
Password prompt: paste a fine-grained token (Contents read and write) from that account. Then Settings > Pages > *Deploy from a branch* > `main` > `/docs`. The site appears at `https://OTHER_USER.github.io/REPO/` and updates on every push.

The page loads the Archivo font from Google Fonts. If that is blocked, it falls back to the system font and still works.

## 5. Optional: deploy the live scoring API
1. On Hugging Face create a Space, SDK **Docker**, blank template.
2. Copy the `api/` folder the notebook wrote into this repo's `api/` folder.
3. In the GitHub repo add a secret `HF_TOKEN` (Settings > Secrets and variables > Actions): a Hugging Face write token.
4. Edit `HF_USER` and `HF_SPACE` in `.github/workflows/deploy-api.yml`, commit and push. The workflow copies `api/` to the Space.
5. The API address is `https://USER-SPACE.hf.space` (lowercase; confirm on the Space page). Put it in `docs/config.js` as `api`, push again, and the "Score a customer" form goes live.

Free Spaces sleep when idle, so the first request can take up to a minute. If the Docker build fails with a scikit-learn error, match the Python tag in `api/Dockerfile` (3.11) to the pinned version in `api/requirements.txt`.

## Before you publish
The notebook and site were tested on stand-in data with the same columns, not on the real dataset. Run the notebook, read the printed numbers, and only then publish.
