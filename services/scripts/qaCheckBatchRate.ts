import { db } from '../shared/db';
import { batches } from '../shared/schema';
const b = await db.select().from(batches);
console.log(b.map((x:any)=>({subject:x.subject, teacherPaymentRate: x.teacherPayRate})));
process.exit(0);
