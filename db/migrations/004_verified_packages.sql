-- Medidas pré-existentes podem ter sido usadas só para testar o sandbox.
ALTER TABLE variants ADD COLUMN package_verified integer NOT NULL DEFAULT 0
  CHECK (package_verified IN (0, 1));
