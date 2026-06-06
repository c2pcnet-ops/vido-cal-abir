import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';

const DATA_DIR = path.join(process.cwd(), 'data');

export function initDefaultAdmin() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  const defaultAdminPassword = bcrypt.hashSync("1234", 10);

  const defaultFiles = [
    { name: 'users.json', default: [] },
    { name: 'rooms.json', default: [] },
    { name: 'tokens.json', default: {} },
    { name: 'admin.json', default: { username: "admin", password: defaultAdminPassword } },
    { name: 'settings.json', default: { maxParticipants: 200, siteName: "ZoomClon", siteTitle: "ZoomClon Video Meetings", contactEmail: "admin@example.com", contactTelegram: "https://t.me/telegram" } },
    { name: 'notices.json', default: [] },
    { name: 'meeting_history.json', default: [] },
  ];

  for (const file of defaultFiles) {
    const filePath = path.join(DATA_DIR, file.name);
    if (!fs.existsSync(filePath)) {
      fs.writeFileSync(filePath, JSON.stringify(file.default, null, 2), 'utf8');
    }
  }
}

export function readData<T>(filename: string): T {
  const filePath = path.join(DATA_DIR, filename);
  try {
    const data = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(data) as T;
  } catch (err) {
    console.error(`Error reading ${filename}`, err);
    return [] as unknown as T;
  }
}

export function writeData<T>(filename: string, data: T) {
  const filePath = path.join(DATA_DIR, filename);
  try {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
  } catch (err) {
    console.error(`Error writing ${filename}`, err);
  }
}
