/* Switch into the correct database */
USE compsci;
GO

/* Sanity check: confirm database */
SELECT DB_NAME() AS current_db;
GO

/* Employees table */
IF OBJECT_ID(N'chip.Employees', N'U') IS NULL
BEGIN
    CREATE TABLE chip.Employees (
        mu_id     INT           NOT NULL PRIMARY KEY,
        name      VARCHAR(255)  NOT NULL,
        email     VARCHAR(255)  NOT NULL,
        position  VARCHAR(255)  NOT NULL
    );
END;
GO

/* Devices table */
IF OBJECT_ID(N'chip.Devices', N'U') IS NULL
BEGIN
    CREATE TABLE chip.Devices (
        serial_padded                VARCHAR(255)  NOT NULL PRIMARY KEY,
        serial_num                   VARCHAR(255)  NOT NULL,
        product                      VARCHAR(255)  NOT NULL,
        asset_tag                    INT           NULL,
        asset_type                   VARCHAR(255)  NOT NULL,
        loc                          VARCHAR(255)  NOT NULL,
        orig_display_name            VARCHAR(255)  NULL,
        assigned_display_name            VARCHAR(255)  NULL,
        identifier                   VARCHAR(255)  NULL,
        fund_source                  VARCHAR(255)  NULL,
        receive_date                 DATE          NOT NULL,
        expected_replace_fiscal_year SMALLINT      NULL
            CHECK (expected_replace_fiscal_year BETWEEN 1900 AND 9999),
        used_by                         VARCHAR(255)  NOT NULL,
        department                   VARCHAR(255),
        custodian_id                 INT           NOT NULL,
        vendor                       VARCHAR(255),
        price                        DECIMAL(10,2) NOT NULL,
        status                       VARCHAR(255)  NOT NULL,

        CONSTRAINT Devices_custodian_fk
            FOREIGN KEY (custodian_id)
            REFERENCES chip.Employees(mu_id)
    );
END;
GO
