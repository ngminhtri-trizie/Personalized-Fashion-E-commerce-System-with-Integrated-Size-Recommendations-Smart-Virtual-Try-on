-- Use the position following the previous stage so repeats never inflate counts.
WITH scoped AS (
 SELECT events, array_position(events,'product_view') AS viewed
 FROM analytics_demo.visit_facts
 WHERE visit_date BETWEEN $1::date AND $2::date
 AND ($3='' OR collection=$3) AND ($4='' OR campaign=$4)
), tried AS (
 SELECT *, CASE WHEN viewed IS NOT NULL THEN array_position(events,'try_on_completed',viewed+1) END AS fitted FROM scoped
), added AS (
 SELECT *, CASE WHEN fitted IS NOT NULL THEN array_position(events,'add_to_cart',fitted+1) END AS cart FROM tried
)
SELECT count(viewed)::int AS views, count(fitted)::int AS fittings, count(cart)::int AS carts,
 count(*) FILTER (WHERE cart IS NOT NULL AND array_position(events,'purchase',cart+1) IS NOT NULL)::int AS purchases,
 count(*) FILTER (WHERE 'purchase'=ANY(events) AND NOT 'try_on_completed'=ANY(events))::int AS direct
FROM added;
