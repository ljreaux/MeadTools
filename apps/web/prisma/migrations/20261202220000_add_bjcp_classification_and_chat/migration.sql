-- Additive only: preserve the legacy catalog and its 2015 category values.
CREATE TABLE "bjcp_ingredient_classifications" (
 "ingredient_id" UUID NOT NULL REFERENCES "bjcp-ingredients"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "edition" TEXT NOT NULL CHECK ("edition" IN ('2015','2026')),
 "status" TEXT NOT NULL CHECK ("status" IN ('reviewed','unknown','ambiguous','process')),
 "group" TEXT, "legacy_category" TEXT, "process_kind" TEXT, "source_url" TEXT, "notes" TEXT,
 "reviewed_at" TIMESTAMPTZ(6), "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY ("ingredient_id", "edition"),
 CHECK (("status" = 'reviewed' AND "group" IS NOT NULL AND "process_kind" IS NULL AND "reviewed_at" IS NOT NULL)
 OR ("status" = 'process' AND "group" IS NULL AND "process_kind" IS NOT NULL AND "reviewed_at" IS NOT NULL)
 OR ("status" IN ('unknown','ambiguous') AND "group" IS NULL AND "process_kind" IS NULL)),
 CHECK ("group" IS NULL OR ("edition" = '2026' AND "group" IN ('pome','grape','berry','stone','fruit','spice','vegetable','malt','hops','experimental'))
 OR ("edition" = '2015' AND "group" IN ('pome','grape','berry','stone','fruit','shv','experimental'))),
 CHECK ("process_kind" IS NULL OR "process_kind" IN ('bochet','barrel','ice_concentration','smoke','unusual_fermentation'))
);
CREATE INDEX "bjcp_ingredient_classifications_edition_status_idx" ON "bjcp_ingredient_classifications"("edition","status");

CREATE TABLE "bjcp_chat_sessions" (
 "id" UUID NOT NULL PRIMARY KEY, "token_hash" TEXT NOT NULL, "ip_hash" TEXT NOT NULL, "origin" TEXT NOT NULL,
 "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, "expires_at" TIMESTAMPTZ(6) NOT NULL,
 "turn_count" INTEGER NOT NULL DEFAULT 0 CHECK ("turn_count" BETWEEN 0 AND 10), "transcript" JSONB NOT NULL DEFAULT '[]',
 CHECK ("expires_at" > "created_at")
);
CREATE UNIQUE INDEX "bjcp_chat_sessions_token_hash_key" ON "bjcp_chat_sessions"("token_hash");
CREATE INDEX "bjcp_chat_sessions_expires_at_idx" ON "bjcp_chat_sessions"("expires_at");
CREATE TABLE "bjcp_chat_turns" (
 "id" UUID NOT NULL PRIMARY KEY,
 "session_id" UUID REFERENCES "bjcp_chat_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE,
 "request_id" UUID NOT NULL, "request_hash" TEXT NOT NULL, "ip_hash" TEXT NOT NULL,
 "model" TEXT NOT NULL, "pricing_version" TEXT NOT NULL,
 "reserved_picousd" BIGINT NOT NULL CHECK ("reserved_picousd" >= 0),
 "accounted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "actual_picousd" BIGINT CHECK ("actual_picousd" >= 0 AND "actual_picousd" <= "reserved_picousd"),
 "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "lease_expires_at" TIMESTAMPTZ(6) NOT NULL, "completed_at" TIMESTAMPTZ(6), "response" JSONB
);
CREATE UNIQUE INDEX "bjcp_chat_turns_session_id_request_id_key" ON "bjcp_chat_turns"("session_id","request_id");
CREATE INDEX "bjcp_chat_turns_accounted_at_idx" ON "bjcp_chat_turns"("accounted_at");
CREATE INDEX "bjcp_chat_turns_created_at_idx" ON "bjcp_chat_turns"("created_at");
CREATE INDEX "bjcp_chat_turns_lease_expires_at_idx" ON "bjcp_chat_turns"("lease_expires_at");
CREATE INDEX "bjcp_chat_turns_ip_hash_lease_expires_at_idx" ON "bjcp_chat_turns"("ip_hash","lease_expires_at");
CREATE TABLE "bjcp_rate_buckets" (
 "key" TEXT NOT NULL PRIMARY KEY, "count" INTEGER NOT NULL DEFAULT 0 CHECK ("count" >= 0), "expires_at" TIMESTAMPTZ(6) NOT NULL
);
CREATE INDEX "bjcp_rate_buckets_expires_at_idx" ON "bjcp_rate_buckets"("expires_at");

CREATE TABLE "bjcp_chat_control" ("id" BOOLEAN NOT NULL DEFAULT true PRIMARY KEY CHECK (id), "enabled" BOOLEAN NOT NULL DEFAULT false);
INSERT INTO "bjcp_chat_control" (id,enabled) VALUES (true,false);

-- Server-only tables: no direct Data API access, including anonymous sessions.
DO $$ DECLARE t TEXT; r TEXT; BEGIN
 FOREACH t IN ARRAY ARRAY['bjcp_chat_control','bjcp_ingredient_classifications','bjcp_chat_sessions','bjcp_chat_turns','bjcp_rate_buckets'] LOOP
  EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
  EXECUTE format('REVOKE ALL ON TABLE %I FROM PUBLIC', t);
  FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
   IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
    EXECUTE format('REVOKE ALL ON TABLE %I FROM %I', t, r);
   END IF;
  END LOOP;
 END LOOP;
END $$;

-- Preserve every 2015 value exactly; null/unrecognized historical categories remain explicit.
INSERT INTO "bjcp_ingredient_classifications" (ingredient_id,edition,status,"group",legacy_category,reviewed_at)
SELECT id,'2015',CASE WHEN category IN ('Berry','Cyser','Melomel','Pyment','Stone Fruit','shv','experimental') THEN 'reviewed' ELSE 'unknown' END,
 CASE category WHEN 'Berry' THEN 'berry' WHEN 'Cyser' THEN 'pome' WHEN 'Melomel' THEN 'fruit' WHEN 'Pyment' THEN 'grape' WHEN 'Stone Fruit' THEN 'stone' WHEN 'shv' THEN 'shv' WHEN 'experimental' THEN 'experimental' END,
 category,CASE WHEN category IN ('Berry','Cyser','Melomel','Pyment','Stone Fruit','shv','experimental') THEN CURRENT_TIMESTAMP ELSE NULL END
FROM "bjcp-ingredients";

-- Curated UUID manifest, shared with the local seed and domain regression fixtures.
-- Exact identity plus label/value guards: renamed or unfamiliar rows stay unknown.
WITH manifest(id,label,value,status,"group",process_kind,source_url,notes) AS (VALUES
 ('007a53a9-4921-4d5c-9dfb-3028473dcf95','Lime','lime','reviewed','fruit',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('00bcdb1a-7248-4ad4-a010-65db1722a9bf','Figs, Dried','figs-dried','reviewed','fruit',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('047144e9-7322-4fb7-8d01-8f0b6e294c20','Light Corn Syrup','light-corn-syrup','reviewed','experimental',NULL,'https://www.bjcp.org/style/2026/M4/',NULL),
 ('05395218-0b11-46ff-885c-af447616b865','Cabernet','cabernet','reviewed','grape',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('0544b32d-7a73-41f3-8898-f082fde5248b','Gewurztaminer','gewurztaminer','reviewed','grape',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('05726d7c-eb90-4bac-8c45-eae8a823f8b0','Chardonnay','chardonnay','reviewed','grape',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('0623453b-934f-47e9-8736-132b4cf76cb9','Rose','rose','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('071b01b7-07e7-4002-9f2e-677b0d18fd2e','Rainier Cherry','rainier-cherry','reviewed','stone',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('0a3ec492-7b73-4f6c-96dd-8f5037413589','Salmonberry','salmonberry','reviewed','berry',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('0b975da6-cb1b-4dc3-81c1-0c5f6c56e0fe','Rosemary','rosemary','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('0bf6793c-ccb7-4038-b3cf-00888f77f9f0','Cabernet Franc','cabernet-franc','reviewed','grape',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('0bfa214d-a3ff-4a16-bf54-289bac32272d','Beet','beet','reviewed','vegetable',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('0c42089a-19f3-4f7a-a508-b6120a7fbcb5','Greengage Plum','greengage-plum','reviewed','stone',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('0dad13aa-2735-4871-b805-2508d7a55c02','Guava','guava','reviewed','fruit',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('0e3e2193-6fd0-41b3-a856-e30c123c2cac','Saffron','saffron','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('0ebcf152-19cb-4c87-bc7a-2640833e620d','Belgian Candi Syrup','belgian-candi-syrup','reviewed','experimental',NULL,'https://www.bjcp.org/style/2026/M4/',NULL),
 ('0f0fc64a-e636-496a-a966-eff33dc95ede','Cabernet Sauvignon','cabernet-sauvignon','reviewed','grape',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('101f7537-986b-4a40-81e5-f932bbfb20fa','Star Anise','star-anise','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('1222529a-67e8-4a4a-879a-4ccb645469c2','Red Currant','red-currant','reviewed','berry',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('12b3427f-ebf3-4bd3-bcde-60971c1724c4','Loquat','loquat','reviewed','pome',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('13bc7e65-30f5-4948-81e2-37ac1667111a','Kiwi','kiwi','reviewed','fruit',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('140dce0b-18e3-42a4-bf80-ba00cd6c9a4d','Ancho Chili','ancho-chili','reviewed','vegetable',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('15353bd1-1a5a-48e9-a64f-38c70dec397a','Horehound','horehound','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('156840f5-36da-418b-90d8-f6bee78ba51d','Coriander','coriander','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('15e57951-5473-40f2-8532-03837e7896b8','Persimmon','persimmon','reviewed','fruit',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('160e3e81-377d-49e9-b19a-cca32764b987','Chamomile','chamomile','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('1740e992-88d1-4e77-9c81-6e32f3a32930','Pinot Blanc','pinot-blanc','reviewed','grape',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('1762d87e-81d3-4a9d-8075-c3dbbd5eab97','Chili Pepper','chili-pepper','reviewed','vegetable',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('17983659-1078-4ad4-b9a3-3af2a759c1e9','Grains of Paradise','grains-of-paradise','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('17c7ec9f-5d3d-4002-b058-3472b2b363c3','Spinach','spinach','reviewed','vegetable',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('1be50b4e-712a-4a22-a164-0cc1e31b3bda','Tangerine','tangerine','reviewed','fruit',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('1c7aaab0-0761-4fc8-9233-38a29c32f95e','Table Sugar','table-sugar','reviewed','experimental',NULL,'https://www.bjcp.org/style/2026/M4/',NULL),
 ('1cf561bf-aba6-4880-9a27-48540dfc9300','Lovage','lovage','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('1e603c49-4581-4032-9797-f80a3c98cb4b','Orange Zest','orange-zest','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('20262a72-4837-48a4-a9ec-e4a0a23279b0','Blueberry','blueberry','reviewed','berry',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('2046bcf1-40bf-4b5c-afc8-48eb0e4729ad','Anaheim Pepper','anaheim-pepper','reviewed','vegetable',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('22bfdedc-5d45-46c0-813d-02485edb70bd','Tart Cherry','tart-cherry','reviewed','stone',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('23579799-c317-4507-b5b6-c38a83d532a6','Apple Juice','apple-juice','reviewed','pome',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('23c63714-0e8c-42e8-bd50-da862df3dfed','Jalapeno','jalapeno','reviewed','vegetable',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('23e5fee5-2afa-4c4f-b5bd-7b9884b4db32','Cascabel','cascabel','reviewed','vegetable',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('24e46978-d546-43ed-b676-0e99866e5513','Coffee','coffee','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('24fe5db8-ce79-41a7-abd9-be04acc9752e','Eucalyptus','eucalyptus','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('25e73d2e-a8a6-436e-be14-c70ff9b89ea0','Oregano','oregano','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('25feba8a-8201-475d-bbd3-167155bde4a6','Yerba Mate','yerba-mate','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('27b10e61-45c2-44e9-a010-a38a65a92785','Bay Leaf','bay-leaf','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('290d7d1c-6002-41e6-9676-e985178694a0','Nutmeg','nutmeg','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('299cdcc1-1457-4058-9f26-5ec1c99e7c43','Yuzu','yuzu','reviewed','fruit',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('2bec1d06-8884-4a5d-8db0-2d1b59d9d044','Bergamot','bergamot','ambiguous',NULL,NULL,'https://www.bjcp.org/style/2026/M3/','Clarify whether whole fruit, juice, zest, or an herb preparation was used.'),
 ('2c6ba02a-ee6f-473c-99ea-41371bb4e4e7','Brown Sugar','brown-sugar','reviewed','experimental',NULL,'https://www.bjcp.org/style/2026/M4/',NULL),
 ('2d2ad289-6170-4d7c-900e-e683f853b0df','Chive','chive','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('2d7fce9a-ad4c-4bf7-9eaf-61015858ec89','Poppy Seed','poppy-seed','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('2d926a55-d3bc-4801-8b13-cda1fc131844','Tamarind','tamarind','reviewed','fruit',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('2db323cc-3333-4bc6-9838-c50635d46da8','Horseradish','horseradish','reviewed','vegetable',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('2e402d8e-71ff-404d-add2-dab8fbb4abe4','Bocheted Honey','bocheted-honey','process',NULL,'bochet','https://www.bjcp.org/style/2026/M4/',NULL),
 ('2fa565fd-1d28-43e2-a651-0485732653a0','Autumn Olive','autumn-olive','reviewed','berry',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('3300154a-104d-4505-abf8-f698f89c2f4e','Lemon Verbena','lemon-verbena','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('35abae06-11d0-42b0-bf6d-4ce40a5ddca7','Green Tea','green-tea','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('35c72ff1-7165-4cf2-b531-4617dbd3af57','Nectarine','nectarine','reviewed','stone',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('386e1d1b-ecfb-4138-8812-036ec3d538cb','Dark Corn Syrup','dark-corn-syrup','reviewed','experimental',NULL,'https://www.bjcp.org/style/2026/M4/',NULL),
 ('3a9b7266-9996-4056-bf5f-741051cdddc0','Cranberry','cranberry','reviewed','berry',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('3b4373e3-1b64-4841-b2db-d32135d80b96','Pineapple','pineapple','reviewed','fruit',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('3be61c04-827d-40b7-918a-2ad47a6450d1','Tea (for flavor)','tea-for-flavor','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('3dde2ce3-b9f4-4f12-a5bf-8968074d1b83','Marigold','marigold','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('3e692ae7-3c4a-48ef-966f-caa98f2d1b6e','Apple','apple','reviewed','pome',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('3eccd962-d229-40c7-90bb-ce9e2591f879','Peach','peach','reviewed','stone',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('41ce5c25-3ef9-4dad-94b3-2a3d306534a4','Carrot','carrot','reviewed','vegetable',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('426bcdc5-9666-4e46-905c-0ad74c2d566c','Prickly Pear','prickly-pear','reviewed','fruit',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('429965b9-fe72-404b-97b9-73287eef4995','Cider Apples','cider-apples','reviewed','pome',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('42d9f478-cad4-4c4e-bfe1-5a80235c4704','White Grape','white-grape','reviewed','grape',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('42e4d21e-62c4-415e-9cd8-f1f7f5231b3f','Borage','borage','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('450d9905-1239-4820-803b-5d828b1ba5b0','Morel Mushroom','morel-mushroom','reviewed','vegetable',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('4593d73d-2336-4f49-a597-e87fd8054531','Rose Hips','rose-hips','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('45ea4be2-a451-45d0-8914-86f5cda56e95','Honeydew Melon','honeydew-melon','reviewed','fruit',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('45f3b13c-f87a-46c2-a189-8a1d7780c0b6','Fennel','fennel','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('46feec0f-dcac-414a-8e57-64a6ec419235','Allspice','allspice','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('4892ff53-1f7c-4441-90b0-c9319416f890','Dragon Fruit','dragon-fruit','reviewed','fruit',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('4c0774d1-16a6-434e-a78a-e05cd3ff91b0','Cloudberry','cloudberry','reviewed','berry',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('4c55d30a-9834-4e7a-8443-9940187c94f5','Habenero','habenero','reviewed','vegetable',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('4ce6f81a-24a1-4326-989f-8e93679ecac6','Quince','quince','reviewed','pome',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('52c6e392-2e13-415c-bbb5-fe22c654171d','Breadfruit','breadfruit','reviewed','fruit',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('55ec6192-1e0f-4fe2-8661-a45dc084fbd3','Boysenberry','boysenberry','reviewed','berry',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('5669bce7-250b-42b5-8e10-ea765b653033','Lemon Balm','lemon-balm','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('5677e2f3-89f1-4361-953a-be20bbfa1851','Marionberry','marionberry','reviewed','berry',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('570434bd-0831-458a-b48a-854ccb7eaffd','Tarragon','tarragon','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('573fdf5a-a945-4cca-9fd5-b2eac553f6fa','Fenugreek','fenugreek','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('59f2a429-5941-499c-b0de-e21f2492f90d','Japanese Chili','japanese-chili','reviewed','vegetable',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('5a458336-9452-4303-bd69-f2022594bb8e','Birdseye Chili','birdseye-chili','reviewed','vegetable',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('5a523410-5d8f-40ff-adc1-4ae8a2c00e1e','Mustard Seed','mustard-seed','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('5b40ec31-d09b-4adf-a485-ea5894a55c2e','Yellow Peach','yellow-peach','reviewed','stone',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('5d8f99e1-8e4b-4155-8176-3090dc345ebb','Sapote','sapote','reviewed','fruit',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('5e25dc3d-385b-4c47-bc6c-549200d34491','Jackfruit','jackfruit','reviewed','fruit',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('60b149b3-cb26-4171-a327-2ee28e1fd5a9','Other Citrus Zest','other-citrus-zest','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('60f20d57-6618-4413-a334-8b31ba847425','Mugwort','mugwort','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('63418516-8b6d-4887-9f7e-96153169d218','Strawberry','strawberry','reviewed','berry',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('655a6c5f-9eed-4b4e-b658-1b71d4fbffdd','Sarsaparilla','sarsaparilla','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('686926c5-2096-4c2c-92d3-1fcbf33942d0','Turbinado Sugar','turbinado-sugar','reviewed','experimental',NULL,'https://www.bjcp.org/style/2026/M4/',NULL),
 ('6882a35c-88d8-469c-aa75-10b3d36b4e62','Porcini','porcini','reviewed','vegetable',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('6a3cce60-9f99-4644-922d-f0ad164b03f3','New Mexico Chili','new-mexico-chili','reviewed','vegetable',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('6a7e674f-4301-4053-91ae-e1857f4f5b38','Other Citrus','other-citrus','reviewed','fruit',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('6ba481de-0b3c-4bf0-b48e-8c652310a471','Feijoa','feijoa','reviewed','fruit',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('6bf6ca34-0038-4152-bdf3-6faa90d49006','Yarrow','yarrow','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('6d026e00-582a-44b4-8ec5-d34ba8131748','Peppercorn','peppercorn','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('702c0eac-c6fb-4701-a4bf-6c492d5467e7','Serrano','serrano','reviewed','vegetable',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('70356f3b-3a14-4bec-86dc-9bf10589d012','Lion''s Mane','lions-mane','reviewed','vegetable',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('70a62a53-8e51-4b00-909b-a597b9c3d0e6','Juniper Berries','juniper-berries','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('711084cd-47c7-47b1-a4a5-e289857fe556','Damson Plum','damson-plum','reviewed','stone',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('71b2a3a8-720d-4ef0-ad6c-75289543ab3f','Sauvignon Blanc','sauvignon-blanc','reviewed','grape',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('73b4007e-4e2b-4c1d-a757-608991412509','Raspberry','raspberry','reviewed','berry',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('744d697a-da24-405d-b03c-e08989c0f0a3','Fig','fig','reviewed','fruit',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('74693f6a-42b5-412b-94ec-0401f0f23a5f','Longan','longan','reviewed','fruit',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('7670b724-d22a-4249-82ef-983197fa80d1','Marechal Foch','marechal-foch','reviewed','grape',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('76a8c04b-31dc-4d42-bf3c-1282a3f4cd50','Cumin','cumin','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('78a33991-491c-461c-b56a-f4af3a02a201','Vanilla','vanilla','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('7e3795bd-fdbe-4bd6-9a6e-87e95450adcf','Raisins','raisins','reviewed','fruit',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('7e93d298-00ca-4a2e-a054-376c83b19e10','Cactus Pear','cactus-pear','reviewed','fruit',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('810699e0-9667-4a2c-9c02-e347a7142616','Starfruit','starfruit','reviewed','fruit',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('83174fe5-6861-4e85-a05b-0dc23ba4946d','Turmeric','turmeric','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('8339afee-a91a-4622-abd9-9eae63462434','Golden Delicious Apple','golden-delicious-apple','reviewed','pome',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('863138c3-76be-4fc1-b833-a020cfe432cc','Black Currant','black-currant','reviewed','berry',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('871da308-f06b-482b-86d9-dc370856a0fe','Mint','mint','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('8845c665-eede-4c82-b8ac-faab459ac87b','Smoked Honey','smoked-honey','process',NULL,'smoke','https://www.bjcp.org/style/2026/M4/',NULL),
 ('8887fc05-6321-4c75-8269-76693b2aad18','Lemongrass','lemongrass','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('8a70a36f-dba9-4f4f-866f-c6af8d27c0dc','Licorice Root','licorice-root','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('8b491f56-9b7f-4ad5-8fc0-959ff3be2308','Spirit-Soaked Oak','spirit-soaked-oak','process',NULL,'barrel','https://www.bjcp.org/style/2026/M4/',NULL),
 ('8b95f361-ef53-4195-9eb0-e4b5f6d8330e','Grape Juice, Purple','grape-juice-purple','reviewed','grape',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('8cd4242f-9564-4178-806d-c94059acb4d8','McIntosh Apple','mc-intosh-apple','reviewed','pome',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('8f16e12f-fa7e-430f-80e2-ef4390dd31b1','Blackberry','blackberry','reviewed','berry',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('8f45369d-dba2-4016-b283-4ec1042802b1','Chaga Mushroom','chaga-mushroom','reviewed','vegetable',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('9392bd8e-e489-43d3-8732-2967364e915c','Apricot','apricot','reviewed','stone',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('93ea448e-c671-405a-a94d-6f8897618574','Grapefruit','grapefruit','reviewed','fruit',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('940eaa8c-73ca-422d-9dfe-21316a45a4ea','Sage','sage','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('94207485-375d-4103-a1a6-8e3ed72f82f7','Papaya','papaya','reviewed','fruit',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('94d5c78b-7834-42d8-add2-b4ccc11a3527','Calamansi','calamansi','reviewed','fruit',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('9530cc2a-e22a-478a-aa16-abf1258b6ec5','Molasses','molasses','reviewed','experimental',NULL,'https://www.bjcp.org/style/2026/M4/',NULL),
 ('95580572-12ff-414c-bf9d-6cc1e59c5472','Mace','mace','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('966898e2-9fe0-47f4-8a55-cfe5ab2aace0','Oregon Grape','oregon-grape','reviewed','berry',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('97733bd0-e9c2-407a-846e-d20dbeaf6d18','Anise Seed','anise-seed','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('97d4d785-5ca0-490d-88ef-e02cb84a5f84','Sweet Potato','sweet-potato','reviewed','vegetable',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('97f31529-72db-42fd-9397-04ed8519dc06','Liquor (e.g. Bourbon, Rum)','liquor-e-g-bourbon-rum','reviewed','experimental',NULL,'https://www.bjcp.org/style/2026/M4/',NULL),
 ('98b31c92-b3f1-4353-8ede-7df1c8aa59ea','Passion Fruit','passion-fruit','reviewed','fruit',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('98b82aec-9dfa-4297-a3b1-0e8334d21425','Cardamom','cardamom','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('993aa7ef-3b46-4257-a6b5-3714af9c4b30','Mombassa Chili','mombassa-chili','reviewed','vegetable',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('9b6ed65c-cd3f-48d4-9f12-8932b46ebf25','Pumpkin','pumpkin','reviewed','vegetable',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('9c1d9ae1-4878-4874-b1b6-91be9fe1fb41','Lavender','lavender','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('9d472128-b7f4-4462-8441-d50192840ce9','Grapefruit Zest','grapefruit-zest','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('a0d242e5-d245-497f-911d-d6cfdd5f9635','Chokeberry','chokeberry','reviewed','berry',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('a0f15d08-c73a-4eae-8935-46513e12e884','Coconut','coconut','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('a2d7a57e-32e5-45e0-ae69-5ad5dc7fadf1','Sweet Woodruff','sweet-woodruff','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('a2d9d57f-4d6c-49da-aa7f-000b65bf217a','Lemon Zest','lemon-zest','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('a2fa0277-6cfb-46a4-aa99-e9c4f9cec01f','Demarara Sugar','demarara-sugar','reviewed','experimental',NULL,'https://www.bjcp.org/style/2026/M4/',NULL),
 ('a36fcce7-a99a-449d-9cf8-e95610f39ad4','Hops','hops','reviewed','hops',NULL,'https://www.bjcp.org/style/2026/M4/',NULL),
 ('a627cc61-36e3-48f2-a633-93e6cc2ae4fb','Gamay Noir','gamay-noir','reviewed','grape',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('a73e810e-1251-4332-8bf8-0c11963fdcfa','Golden Gooseberry','golden-gooseberry','reviewed','berry',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('a92cce41-78c8-4e0b-9834-6948534356d1','Pequin','pequin','reviewed','vegetable',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('a9ee2428-cc97-4bd9-9a5b-a6f016fd744e','Pear','pear','reviewed','pome',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('ad7fbecf-0756-4ad5-b74d-c1d423a3b750','Douglas Fir','douglas-fir','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('adcf3b39-b203-49fb-9abb-08f73539f1c1','Marjoram','marjoram','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('b0a25fa3-1e86-4367-8773-853b133be577','Caraway','caraway','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('b0bb08b3-676d-498f-9251-1f97533a2137','Prunes','prunes','reviewed','stone',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('b13260bc-227d-4343-abd5-870011089412','Hibiscus','hibiscus','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('b8f16898-4828-47c0-95d9-2c049b9f2a00','Vignoles','vignoles','reviewed','grape',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('b9015302-2fd7-4659-8c76-aae3386df8dc','Thai Chilli','thai-chilli','reviewed','vegetable',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('ba51d285-3fd5-4942-82c5-e1fc21b417b5','Pinot Noir','pinot-noir','reviewed','grape',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('bb82f1f8-b432-4183-9c1a-9beb978bc2fd','Merlot','merlot','reviewed','grape',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('bdbdab5a-0f0f-4c7a-82e8-3559103b5bc5','Chocolate','chocolate','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('bf71bda8-37a2-40d8-9feb-46146feb3277','Banana','banana','reviewed','fruit',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('c0460d8d-0f30-4ac4-bb6e-e8355e34d3b3','Plum','plum','reviewed','stone',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('c062e343-ecf6-4df6-8132-9c1312c114b0','Zinfandel','zinfandel','reviewed','grape',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('c0db6140-aec7-498b-8d60-7180ea84fa4a','Orange','orange','reviewed','fruit',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('c2928d81-19f7-4f45-a0d5-12f1ce13c90d','Crabapple','crabapple','reviewed','pome',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('c33a549c-830f-4ae7-890c-38e2cc484a18','Watermelon','watermelon','reviewed','fruit',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('c39d1fc9-e98e-4dc7-a565-8862ef204151','Basil','basil','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('c44c2a74-ed6a-42f4-b767-406c130f0a45','Ginger','ginger','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('c4eb4fac-3498-474a-afd7-ed3fe912b821','Granny Smith Apple','granny-smith-apple','reviewed','pome',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('c6314ea0-139f-4a58-8bb2-3e51e2c40f42','Iced Mead / Ice Concentration','iced-mead-ice-concentration','process',NULL,'ice_concentration','https://www.bjcp.org/style/2026/M4/',NULL),
 ('c6b1aaaa-3f3f-46c1-b76e-3c86ff67233b','Cranberry Juice','cranberry-juice','reviewed','berry',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('c803175a-431b-4883-972f-89bcdb39cf4c','Mango','mango','reviewed','stone',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('c89d2ab4-44e6-443a-b91e-2aa22caaea7b','DeChaunac','de-chaunac','reviewed','grape',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('ca18ea3b-6d76-4f19-af17-d89437f1069d','Cantaloupe','cantaloupe','reviewed','fruit',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('ca378ce8-6a62-4e34-883b-9e7250422f67','Thyme','thyme','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('ca86eb0e-a089-486c-bcb7-9e6294fb6ae9','Lemon','lemon','reviewed','fruit',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('caee5843-866b-4b7b-bdc3-82f4eb99dfb0','Tepin','tepin','reviewed','vegetable',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('ccc8be21-3802-40b3-bf63-f141a2c996db','Ugli Fruit','ugli-fruit','reviewed','fruit',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('cd0596ca-751d-4280-9da4-c6de856add07','Galangal','galangal','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('cd6e819d-d003-4eb0-b531-d51190b9ef46','Lime Zest','lime-zest','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('cf324b64-3532-4282-8d67-98569f91a954','Semillon','semillon','reviewed','grape',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('cf913910-c4f5-4e28-9643-ae238604c8ba','Loganberry','loganberry','reviewed','berry',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('d2f21f26-fa27-4dbd-94fa-0da530546ec8','Grape Juice, White','grape-juice-white','reviewed','grape',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('d3b41590-fb15-4ea9-9e76-a2aa9931f226','Mulberry','mulberry','reviewed','berry',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('d42852eb-86f5-41bd-b4eb-1498aa677664','Celery Seed','celery-seed','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('d5abd24c-5d86-422c-a1ca-7e049b51e11e','Clove','clove','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('d671a64b-ed22-4c03-9cae-76dc95ed7d6c','Black Tea','black-tea','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('d6891145-984e-401f-a32e-1aea6345b95c','Petit Verdot','petit-verdot','reviewed','grape',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('da9f4b78-1a9b-4f97-af83-be8dcb9c9a4b','Riesling','riesling','reviewed','grape',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('dae5bf2d-f1d9-43ba-b037-77d63e6eaec4','Curry Leaf','curry-leaf','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('db1b9ae0-e9f3-47e6-91a0-64973219f98e','Wineberry','wineberry','reviewed','berry',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('db2e18d1-d01f-4756-854b-61a87ea90c76','Cucumber','cucumber','reviewed','vegetable',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('dc0ec37b-1109-454d-9726-6225719a8815','Hyssop','hyssop','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('dd5b2837-23b3-47ad-8281-7d59ab3ab9fe','Date','date','reviewed','fruit',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('de6750ac-1bff-42eb-807e-a9ded1d5434c','Huckleberry','huckleberry','reviewed','berry',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('df181002-e794-4f45-92a1-e631da82bcf8','Elderberry','elderberry','reviewed','berry',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('e11f9fcf-d305-4d68-822e-3d4875a7fdb8','Szechuan Peppercorn','szechuan-peppercorn','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('e3571b73-f4f9-4853-b5f9-ba10f6ded4c4','Pomegranate','pomegranate','reviewed','fruit',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('e3882a26-fc23-47e3-a1eb-2dc7c56d245e','Meadowsweet','meadowsweet','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('e3e4296b-380d-4d25-855f-670b06b01c7e','Chicory Root','chicory-root','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('e4965360-e57e-40bf-ba68-b0e2ad2fddba','Tomato','tomato','reviewed','vegetable',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('e7be27d6-fb80-40bc-a490-5c9489948586','Sweet Cherry','sweet-cherry','reviewed','stone',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('e93160e4-e44e-46e3-91fc-d5d8a52e75b5','Non-Traditional Yeast (e.g. Brett, Lambic)','non-traditional-yeast-e-g-brett-lambic','process',NULL,'unusual_fermentation','https://www.bjcp.org/style/2026/M4/',NULL),
 ('eb7dd1d9-568c-43cd-b0e2-6fe4901a4f3d','Chambourcin','chambourcin','reviewed','grape',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('ec88192c-f176-49cb-892d-087f770edb45','Parsley','parsley','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('ed46ac2b-2098-4bbd-8179-dc217b6e5dfa','Elderflower','elderflower','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('ed5f17f7-70e1-4acf-9e21-01416fb45080','Agave Nectar','agave-nectar','reviewed','experimental',NULL,'https://www.bjcp.org/style/2026/M4/',NULL),
 ('ed6e0178-6d57-43d2-a8d7-d78cb30dcb81','Red Grape','red-grape','reviewed','grape',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('ee7131da-f9ea-4812-bbad-e88c545ffb30','Cinnamon','cinnamon','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('eee4bc2a-1c4a-453d-a307-f283d8219fb4','Serviceberry','serviceberry','reviewed','berry',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('ef38a724-e3ab-4d74-b339-cebae182be4b','Corn Sugar','corn-sugar','reviewed','experimental',NULL,'https://www.bjcp.org/style/2026/M4/',NULL),
 ('f06fbf93-ec6e-427c-aea5-b65093d3c768','Gooseberry','gooseberry','reviewed','berry',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('f1383c44-7bfc-42e5-baad-96d797976c6f','Lychee','lychee','reviewed','fruit',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('f188b90b-49f6-40d7-8c7a-6ed6cabf6cb3','Veyval','veyval','reviewed','grape',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('f2283dfa-cee5-4545-9ac6-9b5818e5998e','Dandelion','dandelion','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('f29be486-2141-48e8-85ac-1d01b24a906d','Spruce Tips','spruce-tips','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('f5cf8119-898e-4aef-b610-7d669459ffca','Reishi Mushroom','reishi-mushroom','reviewed','vegetable',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('f7517e95-3d6d-455e-aa2a-869fe1737d28','Candy Cap','candy-cap','reviewed','vegetable',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('f78fc72b-4514-4718-a77b-74ea7ac972c3','Angelica Root','angelica-root','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('f83c7d8e-7be0-4b7d-b1e1-eae786afa79b','Tabasco','tabasco','reviewed','vegetable',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('f8402e13-04d8-4ead-a496-9291e6799ccc','Concord','concord','reviewed','grape',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('f8d1d72c-f1e5-4762-9c27-bc11cf7e69aa','White Nectarine','white-nectarine','reviewed','stone',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('f8e2e9e3-bc3a-45e4-b253-461e84dbde89','Wasabi','wasabi','reviewed','vegetable',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('f9079499-8342-4e45-8720-7b1e76a2c78d','Syrah','syrah','reviewed','grape',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('f9a7e08c-2755-4a04-a920-ed4add24e99f','Chile de Arbol','chile-de-arbol','reviewed','vegetable',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('fb90e694-6d70-4a48-81ec-8660bd5d992f','Sorghum Syrup','sorghum-syrup','reviewed','experimental',NULL,'https://www.bjcp.org/style/2026/M4/',NULL),
 ('fba74e6b-cb69-4198-bfbb-d5965036bf4f','Stinging Nettle','stinging-nettle','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('fc9b91c0-50a4-4797-82bf-71e1f57db637','Pennyroyal','pennyroyal','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('fde07de0-d569-4182-baad-ea42217a4218','Shiitake Mushroom','shiitake-mushroom','reviewed','vegetable',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('fe42a36d-46ca-4066-9411-c6aefe59d150','Sumac','sumac','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('fef62162-4bb4-4a82-8238-7cd3ea7a9cc8','Rhubarb','rhubarb','reviewed','vegetable',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('ff644086-45df-4c53-bc61-d13e0fbbba81','Rose Petals','rose-petals','reviewed','spice',NULL,'https://www.bjcp.org/style/2026/M3/',NULL),
 ('ff9c79b1-bcab-4fd8-b4bc-64f0aacefffc','Soursop','soursop','reviewed','fruit',NULL,'https://www.bjcp.org/style/2026/M2/',NULL),
 ('ffaa5f5b-2995-4597-b9aa-57dbf2d447f1','Maple Syrup','maple-syrup','reviewed','experimental',NULL,'https://www.bjcp.org/style/2026/M4/',NULL),
 ('ffecc67c-29df-4470-8960-a1bceba76658','Muscadine','muscadine','reviewed','grape',NULL,'https://www.bjcp.org/style/2026/M2/',NULL)
)
INSERT INTO "bjcp_ingredient_classifications" (ingredient_id,edition,status,"group",process_kind,source_url,notes,reviewed_at)
SELECT i.id,'2026',m.status,m."group",m.process_kind,m.source_url,m.notes,
 CASE WHEN m.status IN ('reviewed','process') THEN CURRENT_TIMESTAMP ELSE NULL END
FROM "bjcp-ingredients" i JOIN manifest m ON i.id=m.id::uuid AND i.label IS NOT DISTINCT FROM m.label AND i.value IS NOT DISTINCT FROM m.value;
INSERT INTO "bjcp_ingredient_classifications" (ingredient_id,edition,status,notes)
SELECT i.id,'2026','unknown','Not covered by the reviewed UUID manifest; requires review.' FROM "bjcp-ingredients" i
WHERE NOT EXISTS (SELECT 1 FROM "bjcp_ingredient_classifications" c WHERE c.ingredient_id=i.id AND c.edition='2026');

-- Reviewed GPT-6 Luna prices for the free helper. Preserve all hosted pricing.
INSERT INTO "credit_pricing_versions" (
  "provider", "model", "version",
  "uncached_input_picousd_per_million_tokens",
  "cached_input_picousd_per_million_tokens",
  "output_picousd_per_million_tokens", "effective_at"
)
VALUES (
  'openai', 'gpt-6-luna', 'openai-gpt-6-luna-standard-2026-12-03',
  100000000000, 10000000000, 500000000000,
  '2026-12-03T00:00:00.000Z'
)
ON CONFLICT ("provider", "model", "version") DO NOTHING;
