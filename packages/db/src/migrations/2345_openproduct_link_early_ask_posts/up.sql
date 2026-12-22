-- 2345 (openproduct asks, AK-2 follow-up)
--
-- THE HELP WANTED POSTS WRITTEN BEFORE 2340 NAME THEIR ASKS.
--
-- Context: openproduct
--
-- On 2026-12-12 fifteen asks were opened on three listings, each with a Help
-- wanted post, about ninety minutes before 2340 gave a post a place to name
-- its ask. The posts were published and never linked, so their cards read as
-- a seat's: "Take the seat", to a page with no seat on it, while the ask sat
-- on the Asks tab. A linked post's card says "Help with this" and goes to the
-- ask's own row (post-card.tsx, `SeatAction`).
--
-- EACH PAIR IS NAMED, NOT GUESSED. A post's title was shortened from its
-- ask's in places, so a match on words would miss some; the pairs were read
-- from the listings, where each post was created within a tenth of a second
-- of its ask. Nothing else is touched: no word of a post changes, no date
-- moves, and a post somebody has linked since keeps its link.
--
-- A database without these rows (stage, a local one) updates nothing.
--
-- Idempotent.

UPDATE openproduct.product_posts p
   SET ask_id = a.id
  FROM (VALUES
    -- freeploy
    ('4a2e07f8-2390-4caa-a246-70a68a781a0b'::uuid, '864110d1-a010-4dac-a4a9-dbb6f1dbcf5e'::uuid),
    ('970fd31e-fe4f-48cd-9e42-752215f828c3'::uuid, '1e1b8b55-f495-485c-8a00-d9cb5dfca25c'::uuid),
    ('8f22717b-46ad-45dd-bbe2-f2dcafc47fd8'::uuid, '9534d906-f405-4ef6-b048-b463a0995950'::uuid),
    ('3cb91dc5-2834-4cd3-a50a-d9d75d8f91b1'::uuid, '908a98e1-b2a2-438c-8d73-8559baa3ab74'::uuid),
    ('1e006e69-c335-41b3-99eb-8b2be416dd1e'::uuid, 'dcd3101f-4351-4b04-bf6f-ce76d01badd9'::uuid),
    -- broke-crm
    ('dc088bee-6ff1-4035-a93c-268cd9a72710'::uuid, '9eeae4e6-7598-4767-b0c0-810be0399c8e'::uuid),
    ('89cec8e7-96ae-4198-8c23-22189ea27c22'::uuid, 'a2c9b704-afeb-4c0b-ba54-8a280305faa1'::uuid),
    ('78043ec4-d4d6-4d8c-881f-5194a54480da'::uuid, 'b7ea8b17-9c17-4a75-b29c-68e2ca6e87d4'::uuid),
    ('f0a62f84-84f4-4596-9f4a-a6acbe1bcb10'::uuid, '1452b68d-d132-42c1-bd56-ae3d493fa38c'::uuid),
    ('2e612029-db73-4f02-8ac6-f34ff2dff6e9'::uuid, 'e7c25f3e-e901-4158-96c9-eb917d3cc5cd'::uuid),
    -- openproduct-live
    ('47ddabb2-78ef-4a08-8bbd-ec3190ca91ac'::uuid, '0ba85a23-42a5-48c3-8ec1-9cb371e90c5c'::uuid),
    ('16b6997c-f993-4b31-ae32-1700e59198e0'::uuid, '6683e8ea-80d8-447e-8122-0ed4a8d256db'::uuid),
    ('b111667f-0234-4c29-8939-23c9a819c9af'::uuid, '31373136-00fc-4aa1-8d7c-8537ce7ad7a0'::uuid),
    ('30692ada-8601-4b20-848a-d2ee640329b4'::uuid, '4193cf56-de13-4f1d-bc88-986ed622d013'::uuid),
    ('357d5dd2-843f-4028-a981-3e018fa61b9e'::uuid, '87bc5308-9e63-4c9d-b425-1b0cb689b1d2'::uuid)
  ) AS pair (post_id, ask_id)
  JOIN openproduct.asks a ON a.id = pair.ask_id
 WHERE p.id = pair.post_id
   AND p.profile_id = a.profile_id
   AND p.kind = 'seat'
   AND p.ask_id IS NULL
   AND p.role_opening_id IS NULL;
