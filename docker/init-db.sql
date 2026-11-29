-- Se ejecuta una sola vez, al crear el contenedor de la base de datos.
-- Crea la base de pruebas y activa pgvector en las dos bases.
CREATE DATABASE marketplace_test;

\c marketplace
CREATE EXTENSION IF NOT EXISTS vector;

\c marketplace_test
CREATE EXTENSION IF NOT EXISTS vector;
