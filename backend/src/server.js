import 'dotenv/config';
import { initDatabase } from './db/database.js';
import { seedDatabase } from './db/seed.js';
import { createApp } from './app.js';

const PORT = Number(process.env.PORT || 5000);

const db = initDatabase();
const seedInfo = seedDatabase(db, { force: false });
if (seedInfo.seeded) {
  console.log(`Database seeded automatically with ${seedInfo.employees} employees.`);
}

const app = createApp();
app.listen(PORT, () => {
  console.log(`Smart Attendance HRMS API running at http://localhost:${PORT}`);
});
