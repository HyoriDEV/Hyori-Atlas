ALTER TABLE "global_settings"
ADD COLUMN "disabledServiceTypes" "ServiceType"[] NOT NULL DEFAULT ARRAY[]::"ServiceType"[];
