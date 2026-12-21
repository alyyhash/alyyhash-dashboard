// Create (or reset) the owner account: npm run create-admin -- you@example.com "Your Name" "password"
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const [email, name, password] = process.argv.slice(2);
if (!email || !name || !password || password.length < 10) {
  console.error('Usage: npm run create-admin -- email "Name" "password (10+ characters)"');
  process.exit(1);
}
const db = new PrismaClient();

async function main() {
const passwordHash = await bcrypt.hash(password, 12);
await db.user.upsert({
  where: { email: email.toLowerCase() },
  update: { passwordHash, role: "ADMIN", active: true, name },
  create: { email: email.toLowerCase(), name, passwordHash, role: "ADMIN" },
});
console.log(`Admin ${email} is ready.`);
await db.$disconnect();
}
main();
