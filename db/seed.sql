INSERT INTO products (slug, name, description, collection, price_vnd)
VALUES (
    'ao-so-mi-linen',
    'Áo sơ mi linen',
    'Áo sơ mi dáng rộng, màu kem.',
    'Áo công sở',
    329000
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO product_variants (product_id, sku, color, size, stock_on_hand)
SELECT id, 'LINEN-KEM-M', 'Kem', 'M', 5
FROM products
WHERE slug = 'ao-so-mi-linen'
ON CONFLICT (sku) DO NOTHING;

INSERT INTO size_charts (product_id, size, chest_min_cm, chest_max_cm)
SELECT id, 'M', 88, 94
FROM products
WHERE slug = 'ao-so-mi-linen'
ON CONFLICT (product_id, size) DO NOTHING;