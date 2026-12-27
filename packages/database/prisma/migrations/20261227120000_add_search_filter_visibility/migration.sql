BEGIN;

CREATE TYPE "SearchFilterKind" AS ENUM ('equipmentSet', 'weapon', 'uniqueItem', 'oathSet', 'oathOption');

CREATE TABLE "search_filter_visibility" (
    "kind" "SearchFilterKind" NOT NULL,
    "id" TEXT NOT NULL,
    "option_name" TEXT NOT NULL DEFAULT '',
    "name" TEXT NOT NULL,
    "slot_id" TEXT,
    "type_detail" TEXT,
    "rarity" TEXT,
    "level" INTEGER,
    "shown" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "search_filter_visibility_pkey" PRIMARY KEY ("kind", "id", "option_name"),
    CONSTRAINT "search_filter_visibility_option_check" CHECK (
        ("kind" = 'oathOption' AND btrim("option_name") <> '')
        OR ("kind" <> 'oathOption' AND "option_name" = '')
    )
);

INSERT INTO "search_filter_visibility" ("kind", "id", "name", "shown") VALUES
    ('equipmentSet', '7f788a703a87d783079b41d0fe6448c9', '황금향', true),
    ('equipmentSet', '11f7d203a05ea6f13300c0facb39f11e', '칠흑', true),
    ('equipmentSet', '4ee7bd5912cda6e2a24c1f36d5202b46', '페어리', true),
    ('equipmentSet', '93e7825053bdec4e0f4c12837cf4f57e', '여우', true),
    ('equipmentSet', 'b92ca7784123b5fea9cea40144925194', '용투장', true),
    ('equipmentSet', 'e23286107ba4328af86c83aabc347e9e', '무리', true),
    ('equipmentSet', '7c9c8335b72c2907df20786f8f5b27f0', '세렌디', true),
    ('equipmentSet', '3af7c961e7d8cd8b5b42c5f82af2a0ad', '그림자', true),
    ('equipmentSet', '854dc8c01b1bc231e132dae5df3c52bc', '발키리', true),
    ('equipmentSet', '2877466bc2fc8bedf7799d88167c9fe3', '한계', true),
    ('equipmentSet', '4e65968c4d30898e6879434dc641b6e4', '자연', true),
    ('equipmentSet', '8e9cb65cb6285d7e2f084f440aa18870', '마력', true);

INSERT INTO "search_filter_visibility" ("kind", "id", "name", "slot_id", "rarity", "level", "shown")
SELECT 'uniqueItem', seed.id, seed.name, seed.slot_id, items.item_rarity, items.available_level, true
FROM (VALUES
    ('aa5273499f19ddba846919dbb6857d82', '광휘를 머금은 눈동자', 'RING'),
    ('6e1fcf6e59ed8d5a95dc152b84fe93ce', '만병을 잉태한 역병의 심장', 'SUPPORT'),
    ('df77236c51ea1274a3deb79c3e470695', '우아한 기품의 향수', 'MAGIC_STON'),
    ('14449881bc371352c250502e7b201506', '영롱한 날씨의 큐브', 'EARRING')
) AS seed(id, name, slot_id)
LEFT JOIN items ON items.item_id = seed.id;

WITH oath_sets(id, name, options) AS (
    VALUES
        ('16201', '어둠에 잠긴 그림자 서약', ARRAY['그림자 : 배후 습격', '그림자 : 죽음의 형상', '그림자 : 그림자 동화']),
        ('16202', '태고의 페어리 서약', ARRAY['페어리 : 노블 엠프레스', '페어리 : 로열가드', '페어리 : 페어리 랜드']),
        ('16203', '이상이 담긴 황금 서약', ARRAY['황금 : 끝나지 않는 꿈', '황금 : 황금의 세계', '황금 : 숭배하라, 세상의 왕을']),
        ('16204', '야망의 용투 서약', ARRAY['용투 : 용제 강림', '용투 : 세계를 태우는 불꽃', '용투 : 싸워야만 하는 운명']),
        ('16205', '완전무결한 정화 서약', ARRAY['정화 : 심연의 타락', '정화 : 찬란한 정화', '정화 : 혼돈']),
        ('16206', '운명의 행운 서약', ARRAY['행운 : 찬란한 운명', '행운 : 일궈낸 운명', '행운 : 혼돈의 운명']),
        ('16207', '극복의 한계 서약', ARRAY['한계 : 압도적인 힘', '한계 : 무한동력', '한계 : 오버로드']),
        ('16208', '근원에 닿은 자연 서약', ARRAY['자연 : 자연의 벗', '자연 : 기상 이변', '자연 : 아마겟돈']),
        ('16209', '영전의 발키리 서약', ARRAY['발키리 : 종말의 날', '발키리 : 천벌의 날개', '발키리 : 심판의 창']),
        ('16210', '조화의 여우 서약', ARRAY['여우 : 환상', '여우 : 초월', '여우 : 집중']),
        ('16211', '결속된 무리 서약', ARRAY['무리 : 고독한 사냥꾼', '무리 : 길잡이의 조력자', '무리 : 길잡이의 계승자']),
        ('16212', '경계의 마력 서약', ARRAY['마력 : 매지컬 프리즘', '마력 : 미스틱 웨폰', '마력 : 매직 컨트롤'])
)
INSERT INTO "search_filter_visibility" ("kind", "id", "name", "option_name", "shown")
SELECT 'oathSet'::"SearchFilterKind", id, name, '', true FROM oath_sets
UNION ALL
SELECT 'oathOption'::"SearchFilterKind", id, name, unnest(options), true FROM oath_sets;

INSERT INTO "search_filter_visibility" ("kind", "id", "name", "slot_id", "type_detail", "rarity", "level", "shown")
SELECT DISTINCT ON (adoption.item_id)
    'weapon', adoption.item_id, COALESCE(adoption.item_name, adoption.item_id), adoption.slot_id,
    COALESCE(adoption.item_type_detail, items.item_type_detail), items.item_rarity, items.available_level, true
FROM item_adoption adoption
JOIN items ON items.item_id = adoption.item_id
WHERE adoption.slot_id = 'WEAPON' AND items.available_level = 115 AND items.item_rarity = '태초'
ORDER BY adoption.item_id, adoption.count DESC, adoption.item_name, adoption.item_type_detail;

COMMIT;
