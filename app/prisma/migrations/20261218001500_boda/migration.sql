-- "Casamiento" pasa a llamarse "Boda" en los títulos automáticos
UPDATE "events" SET "title" = 'Boda' || substring("title" from 11)
WHERE "type" = 'WEDDING' AND "title_customized" = false AND "title" LIKE 'Casamiento%';
