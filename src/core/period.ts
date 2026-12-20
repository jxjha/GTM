/** Shared date helper: latest date present in the data becomes "today" for relative windows. */
export const MAX_DATE_SQL = 'SELECT CAST(MAX(date) AS VARCHAR) AS d FROM metrics_daily';
