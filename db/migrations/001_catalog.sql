BEGIN;

CREATE TABLE products (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    slug text NOT NULL UNIQUE,
    name text NOT NULL,
    description text NOT NULL DEFAULT '',
    collection text NOT NULL,
    price_vnd integer NOT NULL CHECK (price_vnd > 0),
    is_active boolean NOT NULL DEFAULT true
);

CREATE TABLE product_variants (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    product_id integer NOT NULL REFERENCES products(id),
    sku text NOT NULL UNIQUE,
    color text NOT NULL,
    size text NOT NULL,
    stock_on_hand integer NOT NULL CHECK (stock_on_hand >= 0),
    reserved_qty integer NOT NULL DEFAULT 0,
    CHECK (reserved_qty BETWEEN 0 AND stock_on_hand),
    UNIQUE (product_id, color, size)
);

CREATE TABLE size_charts (
    product_id integer NOT NULL REFERENCES products(id),
    size text NOT NULL,
    chest_min_cm numeric(5, 1) NOT NULL,
    chest_max_cm numeric(5, 1) NOT NULL,
    CHECK (chest_min_cm > 0 AND chest_max_cm > chest_min_cm),
    PRIMARY KEY (product_id, size)
);

COMMIT;