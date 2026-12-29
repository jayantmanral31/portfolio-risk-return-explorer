import sqlite3
from pathlib import Path
import pandas as pd


# Find the folder that contains this Python file.
# The CSV files are inside its market_data_csv subfolder.
project_folder = Path(__file__).parent
csv_folder = project_folder / "market_data_csv"


# List the six CSV files we want to use.
# The name on the left will become a column in our combined table.
asset_files = {
    "Nifty_50": "Nifty_50.csv",
    "Bank_Nifty": "Bank_Nifty.csv",
    "Gold": "Gold.csv",
    "Silver": "Silver.csv",
    "Bitcoin": "Bitcoin.csv",
    "Ethereum": "Ethereum.csv",
}


# We will build one table of closing prices, one asset at a time.
combined_prices = None


for asset_name, file_name in asset_files.items():

    # Read this asset's CSV file into a pandas table.
    file_path = csv_folder / file_name
    prices = pd.read_csv(file_path)

    # Make sure the two columns needed for this step are present.
    if "Date" not in prices.columns or "Close" not in prices.columns:
        raise ValueError(f"{file_name} must have Date and Close columns")

    # Convert dates and closing prices into usable Python data types.
    # Values that cannot be converted become empty values.
    prices["Date"] = pd.to_datetime(prices["Date"], errors="coerce")
    prices["Close"] = pd.to_numeric(prices["Close"], errors="coerce")

    # Remove rows with an invalid date or closing price.
    prices = prices.dropna(subset=["Date", "Close"])

    # A closing price must be greater than zero to be useful here.
    prices = prices[prices["Close"] > 0]

    # Each asset should have one closing price per date.
    if prices["Date"].duplicated().any():
        raise ValueError(f"{file_name} has more than one row for a date")

    # Keep only Date and Close, and rename Close to the asset name.
    # This makes the final table easier to read.
    one_asset = prices[["Date", "Close"]].copy()
    one_asset = one_asset.rename(columns={"Close": asset_name})

    # The first asset starts the combined table.
    if combined_prices is None:
        combined_prices = one_asset

    # Add each later asset using dates shared by both tables.
    else:
        combined_prices = combined_prices.merge(
            one_asset,
            on="Date",
            how="inner"
        )


# Put the rows in date order and reset the row numbers.
combined_prices = combined_prices.sort_values("Date").reset_index(drop=True)


# Print a quick summary so we can check the combined result.
print(f"Number of shared dates: {len(combined_prices)}")
print(f"First shared date: {combined_prices['Date'].min().date()}")
print(f"Last shared date:  {combined_prices['Date'].max().date()}")
print()
print("First five rows:")
print(combined_prices.head())

# Create a separate folder for processed files if it does not exist.
output_folder = project_folder / "processed_data"
output_folder.mkdir(exist_ok=True)

# Save the combined closing prices as a new CSV file.
output_file = output_folder / "combined_close_prices.csv"
combined_prices.to_csv(output_file, index=False)

print(f"\nSaved combined data to: {output_file}")

# Calculate daily returns from the closing prices.
# For example, a result of 0.01 means a 1% increase.
asset_names = list(asset_files.keys())
daily_returns = combined_prices[asset_names].pct_change()

# Add the dates back to the returns table.
daily_returns.insert(0, "Date", combined_prices["Date"])

# The first row has no previous date to compare with, so remove it.
daily_returns = daily_returns.dropna()

# Save daily returns as a separate processed file.
returns_file = output_folder / "daily_returns.csv"
daily_returns.to_csv(returns_file, index=False)

print(f"Saved daily returns to: {returns_file}")

# Save the data in a SQLite database.
database = sqlite3.connect(project_folder / "portfolio_data.db")

combined_prices.to_sql("close_prices", database, if_exists="replace", index=False)
daily_returns.to_sql("daily_returns", database, if_exists="replace", index=False)

database.close()
print("SQLite database saved.")

# Ask SQLite for the date and two asset prices.
connection = sqlite3.connect(project_folder / "portfolio_data.db")

sample = pd.read_sql_query(
    "SELECT Date, Nifty_50, Bitcoin FROM close_prices LIMIT 5;",
    connection
)

print(sample)
connection.close()

# Count the rows and check the first and last dates.
connection = sqlite3.connect(project_folder / "portfolio_data.db")

summary = pd.read_sql_query(
    "SELECT COUNT(*) AS rows, MIN(Date) AS first_date, MAX(Date) AS last_date "
    "FROM close_prices;",
    connection
)

print(summary)
connection.close()

# Give each of the six assets the same weight.
weight_per_asset = 1 / len(asset_names)
weights = pd.Series(weight_per_asset, index=asset_names)

# Calculate the portfolio's daily return.
portfolio_returns = daily_returns[asset_names].mul(weights).sum(axis=1)

# Start with 10,000 and track how its value changes.
starting_value = 10000
portfolio_value = starting_value * (1 + portfolio_returns).cumprod()

# Save the results.
portfolio_example = pd.DataFrame({
    "Date": daily_returns["Date"],
    "Daily_Return": portfolio_returns,
    "Portfolio_Value": portfolio_value
})

portfolio_example.to_csv(
    output_folder / "equal_weight_example.csv",
    index=False
)

print(f"Ending value: {portfolio_value.iloc[-1]:.2f}")

# Total change from the starting value to the ending value.
total_return = portfolio_value.iloc[-1] / starting_value - 1

# Number of years in the data period.
first_date = daily_returns["Date"].iloc[0]
last_date = daily_returns["Date"].iloc[-1]
years = (last_date - first_date).days / 365.25

# CAGR is the average yearly growth rate across the full period.
cagr = (portfolio_value.iloc[-1] / starting_value) ** (1 / years) - 1

print(f"Total return: {total_return:.2%}")
print(f"CAGR: {cagr:.2%}")