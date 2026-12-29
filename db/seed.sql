//áo sơ mi linen
BEGIN;

INSERT INTO public.product_variants
    (product_id, sku, color, size, stock_on_hand)
SELECT p.id, v.sku, 'Kem', v.size, v.stock
FROM public.products AS p
CROSS JOIN (
    VALUES
        ('LINEN-KEM-S',  'S',  8),
        ('LINEN-KEM-L',  'L',  6),
        ('LINEN-KEM-XL', 'XL', 4)
) AS v(sku, size, stock)
WHERE p.slug = 'ao-so-mi-linen'
ON CONFLICT (product_id, color, size) DO NOTHING;

INSERT INTO public.size_charts
    (product_id, size, chest_min_cm, chest_max_cm)
SELECT p.id, s.size, s.min_cm, s.max_cm
FROM public.products AS p
CROSS JOIN (
    VALUES
        ('S',  82, 88),
        ('L',  94, 100),
        ('XL', 100, 106)
) AS s(size, min_cm, max_cm)
WHERE p.slug = 'ao-so-mi-linen'
ON CONFLICT (product_id, size) DO NOTHING;

COMMIT;

//áo thun cotton
BEGIN;

INSERT INTO public.products
    (slug, name, description, collection, price_vnd)
VALUES
    ('ao-thun-cotton', 'Áo thun cotton',
     'Áo thun cotton dáng rộng, phù hợp mặc hằng ngày.',
     'Áo mặc hằng ngày', 249000)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.product_variants
    (product_id, sku, color, size, stock_on_hand)
SELECT p.id, v.sku, v.color, v.size, v.stock
FROM public.products AS p
CROSS JOIN (
    VALUES
        ('COTTON-TRANG-S', 'Trắng', 'S', 8),
        ('COTTON-TRANG-M', 'Trắng', 'M', 10),
        ('COTTON-TRANG-L', 'Trắng', 'L', 6),
        ('COTTON-DEN-M',   'Đen',   'M', 7),
        ('COTTON-DEN-L',   'Đen',   'L', 5),
        ('COTTON-DEN-XL',  'Đen',   'XL', 3)
) AS v(sku, color, size, stock)
WHERE p.slug = 'ao-thun-cotton'
ON CONFLICT (product_id, color, size) DO NOTHING;

INSERT INTO public.size_charts
    (product_id, size, chest_min_cm, chest_max_cm)
SELECT p.id, s.size, s.min_cm, s.max_cm
FROM public.products AS p
CROSS JOIN (
    VALUES
        ('S',  82, 88),
        ('M',  88, 94),
        ('L',  94, 100),
        ('XL', 100, 106)
) AS s(size, min_cm, max_cm)
WHERE p.slug = 'ao-thun-cotton'
ON CONFLICT (product_id, size) DO NOTHING;

COMMIT;