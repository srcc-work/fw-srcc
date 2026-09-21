import { db } from '../shared/db';
import { studentRegistrations, cohorts } from '../shared/schema';
import { eq, like } from 'drizzle-orm';

const apps = await db.select().from(studentRegistrations).where(like(studentRegistrations.email, 'qa-test-%'));
console.log('APPS', JSON.stringify(apps, null, 2));
const cohort = await db.select().from(cohorts).where(eq(cohorts.name, 'Achiever XI')).limit(1);
console.log('COHORT', cohort[0]?.id);
if (apps[0] && cohort[0]) {
  await db.update(studentRegistrations)
    .set({ status: 'REG_FEE_PAID', regFeePaidAt: new Date(), selectedCohortId: cohort[0].id, razorpayPaymentId: 'qa_manual_test_payment' })
    .where(eq(studentRegistrations.id, apps[0].id));
  console.log('Advanced to REG_FEE_PAID with cohort', cohort[0].id);
}
process.exit(0);
