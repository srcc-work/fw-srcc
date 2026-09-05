// Body for the "you've been scheduled for an evaluation class" notification
// sent to a teacher applicant (createEvaluationBatch, auth-service/controllers.ts).

export interface EvaluationInviteParams {
  fullName: string;
  scheduledFor: Date;
  evalLink: string;
}

export const EVALUATION_INVITE_TITLE = "Update on Your Teaching Application: Evaluation Round Scheduled";

export function evaluationInviteBody({ fullName, scheduledFor, evalLink }: EvaluationInviteParams): string {
  const scheduledLabel = scheduledFor.toLocaleString([], { dateStyle: "full", timeStyle: "short" });
  return `Dear ${fullName},

Congratulations on being selected for the evaluation round! Your demo classroom session has been scheduled for ${scheduledLabel}.

Please join the session at the scheduled time using your secure access link:
${evalLink}

If you have any questions or need to reschedule, please contact our support team.

Best regards,
The Flextudy Team`;
}
