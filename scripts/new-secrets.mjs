import {randomBytes} from 'node:crypto';
console.log('คัดลอกค่าเหล่านี้ไปตั้งใน Environment ของเซิร์ฟเวอร์ เก็บเป็นความลับ ไม่ส่งในแชต');
console.log('SESSION_SECRET='+randomBytes(32).toString('hex'));
console.log('SETUP_CODE='+randomBytes(32).toString('hex'));
