# Warehouse Finance India — research website

A responsive, India-focused research website based on the supplied 13-slide project deck, expanded with Indian regulatory, government and institutional sources. It uses a Flask application and a local SQLite database. The public website reads its data from the database through `/api/data`; the admin panel writes changes to the same database.

## Run locally (Windows)

1. Install Python 3.10 or newer.
2. Extract the ZIP to a folder.
3. Double-click `run.bat` (or run the following commands in Command Prompt from this folder):

   ```bat
   python -m venv .venv
   .venv\Scripts\activate
   python -m pip install -r requirements.txt
   python app.py
   ```

4. Open <http://127.0.0.1:5000>.
5. Open <http://127.0.0.1:5000/admin> to edit the data. The local demonstration password is `warehouse-demo`.

The application runs on your computer. It is not automatically published to a public domain.

## Edit data directly in the admin panel

- Visit `/admin` and sign in.
- Select a row in **Website metrics** to load it into the form.
- Change its value, period, description/caveat or source ID, then click **Save changes**.
- Add new metrics with **Add metric**. Keep existing `metric_key` values unchanged when editing existing data; the key is how the website identifies a metric.
- Add, update or delete a year in **Annual e-NWR pledge finance**. This updates the chart on the public site.
- Refresh the public page to see the saved values.

## Edit from Excel and import

The workbook is included at `data/warehouse_finance_data.xlsx` and is also supplied separately as `warehouse_finance_data.xlsx`.

### Metrics sheet

1. Open the workbook and edit the **Metrics** worksheet.
2. Keep the header row and `metric_key` values intact for existing metrics.
3. In Excel, choose **Save As → CSV UTF-8** while the Metrics worksheet is active.
4. In `/admin`, use **Import Metrics CSV** to upload that CSV.

The supported headers are:

`metric_key, section, title, value, unit, period_or_as_of, description, source_id, confidence, display_on_site`

### Pledge Finance sheet

Follow the same process with the **Pledge Finance** worksheet and upload it using **Import Pledge Finance CSV**. Its supported headers are:

`financial_year, value, source_id, note`

### Sources sheet

You can also edit the **Sources** worksheet and import it using **Import Sources CSV**. The supported headers are:

`source_id, institution, title, date, source_type, url, usage_note`

Keep source IDs stable where metrics refer to them. The admin panel also allows direct editing of source details and URLs.

CSV imports update matching records and add new records. They do not delete database rows that are absent from the CSV; use the admin panel's Delete controls when a record should be removed.

## Database and backup

- SQLite database: `data/warehouse_finance.db` (created automatically on first run).
- Seed data: `data/seed_data.json`.
- Back up `data/warehouse_finance.db` before making bulk imports or deployment changes.
- `GET /api/data` returns the current public website data; `/health` is a simple health check.

## Before public deployment

This package is configured for local use. Before exposing it to the internet:

1. Set a strong unique `WAREHOUSE_ADMIN_PASSWORD` environment variable.
2. Set a long random `WAREHOUSE_SECRET_KEY` environment variable.
3. Run behind a production WSGI server (for example, Gunicorn on Linux or Waitress on Windows), with HTTPS enabled.
4. Use a persistent disk for the SQLite database and back it up regularly. For multiple application instances, migrate to a managed database.
5. Review access controls, rate limits, backups and all displayed source dates before public release.

Do not run Flask's development server as a public production service.

## Research and data notes

- Priority-sector lending thresholds are classification criteria subject to RBI conditions; they are **not** guaranteed loan sanctions and are **not** LTV ratios.
- FY 2024–25 WDRA figures in the Department of Food & Public Distribution Annual Report are shown only through **31 December 2024** where identified as partial-year. The FY 2024–25 annual pledge-finance series figure is shown separately as the annual total cited in the WDRA annual-report series catalogue.
- AIF supports eligible post-harvest infrastructure. It is not the same facility as working-capital finance raised by pledging inventory stored in a warehouse.
- The Maharashtra warehouse-receipt-finance estimate is from a 2018 NABARD report and is explicitly presented as historical, not as a current market-size estimate.
- Percentage estimates in the original slides for price uplift, credit access gain, working-capital cycle gains, NPA reduction and typical LTV are flagged as unverified unless a traceable source/methodology is supplied.
- This website is for academic/research use, not a loan offer, legal opinion or investment recommendation. Check the latest circulars and lender-specific terms before relying on any rule or figure.
