// Crea o actualiza un usuario desde la línea de comandos.
// Uso: node scripts/create-admin.mjs <usuario> "<Nombre>" [ADMIN|ORGANIZER|RECEPTION|STOCK]
// La contraseña se toma de la variable de entorno NEW_PASSWORD (no se guarda en el código).
import pg from "pg";
import { hash } from "@node-rs/argon2";

const [username, name = username, role = "ADMIN"] = process.argv.slice(2);
const password = process.env.NEW_PASSWORD;
if (!username || !password) {
  console.error('Uso: NEW_PASSWORD="..." node scripts/create-admin.mjs <usuario> "<Nombre>" [ADMIN|ORGANIZER|RECEPTION|STOCK]');
  process.exit(1);
}
if (!["ADMIN", "ORGANIZER", "RECEPTION", "STOCK"].includes(role)) {
  console.error("Rol inválido");
  process.exit(1);
}
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
const passwordHash = await hash(password, { memoryCost: 19456, timeCost: 2, parallelism: 1 });
const mustChange = process.env.MUST_CHANGE === "1";
await client.query(
  `INSERT INTO users (id, username, name, password_hash, role, can_add_late_guests, active, must_change_password, created_at, updated_at)
   VALUES (gen_random_uuid(), $1, $2, $3, $4::"Role", true, true, $5, now(), now())
   ON CONFLICT (username) DO UPDATE SET password_hash = EXCLUDED.password_hash, role = EXCLUDED.role, active = true,
     must_change_password = EXCLUDED.must_change_password, updated_at = now()`,
  [username.toLowerCase(), name, passwordHash, role, mustChange],
);
await client.end();
console.log(`Usuario «${username.toLowerCase()}» listo con perfil ${role}.`);
