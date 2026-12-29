# Portfolio Risk & Return Explorer

An end-to-end data analysis project that turns historical market CSV files into a cleaned dataset, checks the results, calculates portfolio measures, and presents the findings in an interactive website and PDF report. It uses Python and SQLite for repeatable processing, with Excel for a second review of the exported results.

**This is a historical learning tool. It does not predict future results or give investment advice.**

- **Website:** https://jayantmanral31.github.io/portfolio-risk-return-explorer/
- **API:** https://portfolio-risk-return-explorer.onrender.com
- **GitHub:** https://github.com/jayantmanral31/portfolio-risk-return-explorer

## Data analyst skills shown

- **Data collection and preparation:** work with historical CSV files from multiple asset classes.
- **Data cleaning:** fix data types, remove unusable records, check positive prices, and handle duplicate dates.
- **Data quality checks:** compare row counts and date ranges, confirm shared dates, and review the output in Excel.
- **Excel analysis:** inspect exported data, check totals and summary statistics, and use PivotTables to explore results by year.
- **Python and pandas:** create a repeatable workflow for cleaning, combining, and calculating data.
- **SQL and SQLite:** store the clean data in tables and query only the assets and dates needed for a calculation.
- **Analysis and reporting:** calculate return and risk measures, draw a chart, and create a PDF summary.

## What the website does

1. Lets a user choose one or more assets and give each a percentage weight.
2. Checks that the weights add up to 100%.
3. Lets a user choose a date range and starting amount in Indian rupees.
4. Calculates portfolio growth and several historical measures of return and risk.
5. Shows the portfolio value chart and the results on the page.
6. Lets the user print or save a PDF report with the portfolio results, chart, and selected assets and weights.

The PDF does **not** include a long table of every daily price. In the browser print window, choose **Save as PDF** to create the file.

## Project files

```text
project 1/
├── .github/
│   └── workflows/
│       └── deploy-pages.yml
├── market_data_csv/
│   ├── Bank_Nifty.csv
│   ├── Bitcoin.csv
│   ├── Copper.csv
│   ├── Ethereum.csv
│   ├── Gold.csv
│   ├── Nifty_50.csv
│   ├── Nifty_IT.csv
│   └── Silver.csv
├── processed_data/
│   ├── combined_close_prices.csv
│   ├── daily_returns.csv
│   └── equal_weight_example.csv
├── web/
│   ├── app.js
│   ├── index.html
│   └── style.css
├── app.py
├── portfolio_data.db
├── prepare_data.py
├── .gitattributes
├── .gitignore
└── README.md
```

### What each file is for

| File or folder | What it does |
|---|---|
| `market_data_csv/` | Raw CSV files. `prepare_data.py` currently uses Nifty 50, Bank Nifty, Gold, Silver, Bitcoin and Ethereum. Copper and Nifty IT are present but are not part of the current calculator. |
| `prepare_data.py` | Reads the six CSV files, cleans their dates and closing prices, joins their shared dates, calculates daily returns, and saves processed CSV files and the SQLite database. It also makes a simple equal-weight example CSV. |
| `processed_data/combined_close_prices.csv` | Closing prices for the six assets on dates shared by all of them. |
| `processed_data/daily_returns.csv` | Daily percentage changes for those assets. The first price date has no earlier price to compare with, so it has no return row. |
| `processed_data/equal_weight_example.csv` | Example result made by `prepare_data.py` using the same weight for each of the six assets. The website does not use this file for a user's calculation. |
| `portfolio_data.db` | SQLite database used by the website API. It has a `close_prices` table and a `daily_returns` table. |
| `app.py` | Python web server and API. It serves the website files locally and calculates portfolio results from the SQLite database. |
| `web/index.html` | Page content and layout: headings, asset selectors, date fields, chart area, results, examples, and report button. |
| `web/style.css` | Website appearance: fonts, spacing, colors, cards, chart layout, buttons, pop-up help, and mobile layout. |
| `web/app.js` | Website behavior: loading data, opening asset lists, checking weights, sending calculations to the API, drawing the chart, showing results, and preparing the PDF report. |
| `.github/workflows/deploy-pages.yml` | GitHub Actions workflow that publishes the `web/` folder to GitHub Pages when website files are pushed to the `main` branch. |
| `.gitignore` | Lists generated or local files Git should leave out of commits. |
| `.gitattributes` | Keeps text-file line endings consistent when the project is used on different computers. |
| `README.md` | This guide to the project. |

## Assets in the calculator

| Asset | Group | Price unit used in the source data |
|---|---|---|
| Nifty 50 | Indexes | Index points |
| Bank Nifty | Indexes | Index points |
| Gold | Metals | INR per 10 grams |
| Silver | Metals | INR per kilogram |
| Bitcoin | Crypto | INR per coin |
| Ethereum | Crypto | INR per coin |

The calculator compares percentage returns. That means the asset price units do not need to match. The portfolio's starting and ending values are example INR amounts, calculated by applying the selected percentage returns to the starting amount.

## How the data is prepared

The current input CSV files were downloaded from Yahoo Finance using `yfinance`. `prepare_data.py` does not download anything from the internet; it reads the CSV files already in `market_data_csv/`.

For each selected CSV, the script:

1. Reads the `Date` and `Close` columns.
2. Converts dates and closing prices into usable values.
3. Removes rows with a bad date, bad price, or a price at or below zero.
4. Keeps one closing price per date. It stops with an error if a file has duplicate dates.
5. Joins the six assets using dates shared by all six. This gives each calculation the same set of dates.
6. Saves combined closing prices, daily returns, and two SQLite tables.

A daily return is the percentage change from one available close to the next:

```text
Daily return = (Today's closing price / Previous closing price) - 1
```

For example, `0.01` means a 1% increase and `-0.02` means a 2% decrease. The first date has no previous price, so it cannot have a daily return.

## Excel review and PivotTable workflow

Python does the repeatable data cleaning. Excel is useful as a separate visual check of the files Python creates. The exported `equal_weight_example.csv` was opened in Excel to review its `Date`, `Daily_Return`, and `Portfolio_Value` columns. The portfolio-value cells were also selected to review Excel's count, average, and sum summary. This is a quick check alongside the Python output, not a replacement for the code checks.

For another Excel quality check, open `combined_close_prices.csv` or `daily_returns.csv`, select the data, and press **Ctrl+T** to make an Excel Table. Filters then make it easier to inspect dates, blanks, and unusual values. Helpful checks include:

| Check | Example Excel formula or action | What it helps find |
|---|---|---|
| Count numeric prices | `=COUNT(B2:B2183)` | Whether prices were imported as numbers. |
| Find blank prices | `=COUNTBLANK(B2:B2183)` | Missing values in a price column. |
| Check date range | `=MIN(A2:A2183)` and `=MAX(A2:A2183)` | The first and last dates in the file. |
| Find duplicate dates | Add a helper column with `=IF(COUNTIF($A:$A,A2)>1,"Duplicate","OK")` | Dates that occur more than once. |
| Check portfolio value | `=previous_value*(1+daily_return)` | Whether the running value follows the return formula. |

The row numbers in these examples are illustrative; use the last row in the file you opened. In `equal_weight_example.csv`, column A is Date, B is Daily_Return, and C is Portfolio_Value.

### Example PivotTable summary

A PivotTable can show how the equal-weight example changed over time:

1. Open `equal_weight_example.csv` in Excel and select a cell in the data.
2. Choose **Insert → PivotTable**.
3. Put `Date` in **Rows**. In the PivotTable, group the dates by **Years**.
4. Put `Daily_Return` in **Values** and set it to **Average**.
5. Put `Date` in **Values** again and set it to **Count** to see how many observations are in each year.
6. Add `Portfolio_Value` to **Values** and set it to **Min** and **Max** to see the value range in each year.

This summary helps compare years and spot missing observations or unusual periods. Daily returns should not simply be added to get annual portfolio performance, because returns compound. To show yearly portfolio growth, compare the first and last portfolio values for each year.

The repository contains the CSV and SQLite outputs, not a separate Excel workbook. The PivotTable steps above describe a repeatable Excel analysis of the exported data.

## How the calculator works

The browser sends the chosen weights, start date, end date, and starting value to `app.py`. The API checks that at least one asset is chosen, all asset names are allowed, weights add up to 100%, the dates are in order, and the starting value is above zero.

For each shared date, the calculator makes a weighted daily portfolio return:

```text
Portfolio daily return = sum(asset daily return × asset weight)
```

Weights are treated as percentages. For example, a 60% weight is used as `0.60` in the calculation. The model resets the target weights on every shared market date, which represents daily rebalancing in this simplified example.

It then compounds the portfolio value one date at a time:

```text
Today's portfolio value = Yesterday's portfolio value × (1 + today's portfolio return)
```

The calculator displays these measures:

| Result | Simple meaning | Calculation idea |
|---|---|---|
| Ending value | Modeled value at the end of the selected period. | Final compounded portfolio value. |
| Total return | Overall increase or decrease during the period. | `(ending value / starting value) - 1` |
| CAGR | Smoothed average yearly growth over the chosen period. | `(ending value / starting value)^(365.25 / number of days) - 1` |
| Volatility | How much daily portfolio returns moved up and down, shown as a yearly estimate. | Sample standard deviation of daily returns × `√252` |
| Sharpe ratio | Average return compared with the amount of movement. | Average daily return × `252` ÷ annualized volatility. The assumed risk-free rate is 0%. |
| Maximum drawdown | Largest fall from a previous high value. | Lowest `(portfolio value / highest value so far) - 1` |

`252` is used as an approximate number of market days in a year. The chart starts at the chosen amount and follows the calculated portfolio value through the selected dates.

### Example portfolios

The beginner, intermediate, and advanced example buttons load fixed sample mixes. They were chosen by comparing historical mixes in 5% weight steps within different maximum-drawdown ranges. They are examples for exploring the tool, not personal recommendations or a measure of what is suitable for a person.

## How the PDF report works

After a successful calculation, the **Download PDF report** button becomes available. It opens a clean report in a new browser window and opens the browser's print window. Choose **Save as PDF** there.

The report includes:

- The chosen dates and number of shared observations.
- Starting value, ending value, total return, CAGR, volatility, Sharpe ratio, and maximum drawdown.
- A chart of modeled portfolio growth.
- The selected assets, their groups, weights, and price units.
- The source and key assumptions.

Changing assets, weights, dates, or starting value clears the old result until the user calculates again. This helps prevent a report from using old inputs.

## How the website and API talk

`web/app.js` uses these API routes on `app.py`:

- `GET /api/config` returns the asset names and available date range.
- `POST /api/portfolio` receives the chosen portfolio and returns its measures and chart data for the page and PDF report.

Example request body:

```json
{
  "weights": {
    "Nifty_50": 40,
    "Gold": 35,
    "Bitcoin": 25
  },
  "startDate": "2017-11-10",
  "endDate": "2026-12-29",
  "startingValue": 100000
}
```

The weights in this example add up to 100%. The dates should be within the data range available in the database.

## Run the project in VS Code

1. Open the `project 1` folder in VS Code.
2. Open **Terminal → New Terminal**.
3. If you only want to run the existing website, enter:

   ```powershell
   python app.py
   ```

4. Open this address in your browser: `http://127.0.0.1:8000`
5. To stop the local server, click the terminal and press **Ctrl+C**.

`app.py` uses Python's built-in libraries, so it does not need a package install for normal use. If the `python` command is not recognized, install Python or select the correct Python installation in VS Code.

### Rebuild the processed data (optional)

Do this only if you have updated or replaced the raw CSV files. The CSV files need `Date` and `Close` columns.

1. In the VS Code terminal, install pandas if needed:

   ```powershell
   python -m pip install pandas
   ```

2. Run the preparation script:

   ```powershell
   python prepare_data.py
   ```

3. It recreates the processed CSV files and `portfolio_data.db`.
4. Run the website again with `python app.py`.

## How publishing works

The project uses two hosted parts:

- **GitHub Pages** publishes the static files in `web/` so people can open the website.
- **Render** runs `app.py` and answers the website's API requests.

The GitHub Pages workflow is set to deploy when files inside `web/` are pushed to `main`. The Render service must be connected to this GitHub repository and run `python app.py` as its start command. When you make a change in VS Code, save it, commit it in GitHub Desktop, and push it to GitHub. GitHub Actions publishes website changes; Render publishes API changes when its connected service deploys the new commit.

## Data limits and important notes

- Only dates shared by the selected assets are compared.
- The model uses daily `Close` prices without adjustment.
- Index returns are historical proxies, not direct investment returns.
- Dividends, fees, taxes, slippage, and real-world trading are not included.
- Crypto returns on dates without matching market observations are not included.
- Historical results do not show what will happen in the future.
- Example portfolios are not tailored recommendations.

## Short interview explanation

> I built an end-to-end data analysis project using Python, pandas, SQLite, Excel, and a web dashboard. I cleaned and validated historical CSV data in Python, joined records on shared dates, and created daily returns. I reviewed the exported results in Excel and used summary statistics as a second check; I also documented a PivotTable workflow for comparing yearly observations and returns. The website lets a user choose assets and weights, and the Python API calculates portfolio growth, return, and risk measures. The dashboard includes a chart and a PDF summary. The website is hosted on GitHub Pages and the API runs on Render.
