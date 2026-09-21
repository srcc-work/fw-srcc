import { db } from '../shared/db';
import { cohorts, batches, classes } from '../shared/schema';

const c = await db.select().from(cohorts);
console.log('cohorts', c.map((x: any) => ({ id: x.id, name: x.name })));
const b = await db.select().from(batches);
console.log('batches', b.length, b.map((x: any) => ({ id: x.id, subject: x.subject, cohortId: x.cohortId, teacherId: x.teacherId })));
const cl = await db.select().from(classes);
console.log('classes', cl.length);
process.exit(0);
