-- How many reports each day has taken (#855), as shyden.co.uk's migrations/0002_report_counts.sql.
CREATE TABLE report_counts (
  day     TEXT NOT NULL,                     -- UTC date, YYYY-MM-DD
  counter TEXT NOT NULL,                     -- 'all', or HMAC-SHA-256(secret, day + ' ' + connection), 64 hex: never an address
  count   INTEGER NOT NULL CHECK (count >= 1),
  PRIMARY KEY (day, counter)
);
