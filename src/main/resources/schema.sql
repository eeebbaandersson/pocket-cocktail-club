DROP TABLE IF EXISTS drink_categories;
DROP TABLE IF EXISTS drink_ingredients;
DROP TABLE IF EXISTS categories;
DROP TABLE IF EXISTS ingredients;
DROP TABLE IF EXISTS drinks;


CREATE TABLE drinks (
                        drink_id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
                        name VARCHAR(255) NOT NULL,
                        instructions TEXT,
                        sweetness_score INT,
                        spirit_forward_score INT

);


CREATE TABLE ingredients (
                             ingredient_id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
                             name VARCHAR(255) NOT NULL UNIQUE,
                             is_alcoholic BOOLEAN DEFAULT FALSE
);


CREATE TABLE categories (
                            category_id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
                            name VARCHAR(255) NOT NULL UNIQUE
);


CREATE TABLE drink_ingredients (
                                   drink_id INT,
                                   ingredient_id INT,
                                   quantity DOUBLE PRECISION,
                                   unit VARCHAR(50),
                                   PRIMARY KEY (drink_id, ingredient_id),
                                   FOREIGN KEY (drink_id) REFERENCES drinks(drink_id) ON DELETE CASCADE,
                                   FOREIGN KEY (ingredient_id) REFERENCES ingredients(ingredient_id) ON DELETE CASCADE
);


CREATE TABLE drink_categories (
                                  drink_id INT,
                                  category_id INT,
                                  PRIMARY KEY (drink_id, category_id),
                                  FOREIGN KEY (drink_id) REFERENCES drinks(drink_id) ON DELETE CASCADE,
                                  FOREIGN KEY (category_id) REFERENCES categories(category_id) ON DELETE CASCADE
);
