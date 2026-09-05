export const ROLES = {
  ADMIN: 'ADMIN',
  TEACHER: 'TEACHER',
  STUDENT: 'STUDENT',
  PARENT: 'PARENT',
};

export const ACTIONS = {
  // --- Class Actions ---
  CLASS_APPROVE: {
    type: 'CLASS_APPROVE',
    allowedRoles: [ROLES.ADMIN],
    notifyRoles: [ROLES.TEACHER],
    notificationCategory: 'CLASS',
    notificationType: 'CLASS_APPROVED',
  },
  CLASS_CREATE: {
    type: 'CLASS_CREATE',
    allowedRoles: [ROLES.ADMIN, ROLES.TEACHER],
    notifyRoles: [ROLES.STUDENT, ROLES.ADMIN],
    notificationCategory: 'CLASS',
    notificationType: 'CLASS_CREATED',
  },
  CLASS_EDIT: {
    type: 'CLASS_EDIT',
    allowedRoles: [ROLES.ADMIN, ROLES.TEACHER],
    notifyRoles: [ROLES.STUDENT],
    notificationCategory: 'CLASS',
    notificationType: 'CLASS_UPDATED',
  },
  CLASS_DELETE: {
    type: 'CLASS_DELETE',
    allowedRoles: [ROLES.ADMIN, ROLES.TEACHER],
    notifyRoles: [ROLES.STUDENT, ROLES.ADMIN],
    notificationCategory: 'CLASS',
    notificationType: 'CLASS_DELETED',
  },

  // --- Batch / Course Actions ---
  COURSE_CREATE: {
    type: 'COURSE_CREATE',
    allowedRoles: [ROLES.ADMIN, ROLES.TEACHER],
    notifyRoles: [ROLES.ADMIN],
    notificationCategory: 'BATCH',
    notificationType: 'COURSE_CREATED',
  },
  COURSE_EDIT: {
    type: 'COURSE_EDIT',
    allowedRoles: [ROLES.ADMIN, ROLES.TEACHER],
    notifyRoles: [ROLES.STUDENT],
    notificationCategory: 'BATCH',
    notificationType: 'COURSE_UPDATED',
  },
  COURSE_DELETE: {
    type: 'COURSE_DELETE',
    allowedRoles: [ROLES.ADMIN],
    notifyRoles: [ROLES.TEACHER, ROLES.STUDENT],
    notificationCategory: 'BATCH',
    notificationType: 'COURSE_DELETED',
  },

  // --- Student Preferences / Requests ---
  STUDENT_PREFERENCE_UPDATE: {
    type: 'STUDENT_PREFERENCE_UPDATE',
    allowedRoles: [ROLES.STUDENT, ROLES.ADMIN],
    notifyRoles: [ROLES.ADMIN],
    notificationCategory: 'ENROLLMENT',
    notificationType: 'PREF_UPDATED',
  },
  STUDENT_SUBJECT_ADD: {
    type: 'STUDENT_SUBJECT_ADD',
    allowedRoles: [ROLES.STUDENT, ROLES.ADMIN],
    notifyRoles: [ROLES.ADMIN],
    notificationCategory: 'ENROLLMENT',
    notificationType: 'SUBJECT_ADDED',
  },
  STUDENT_SUBJECT_EDIT: {
    type: 'STUDENT_SUBJECT_EDIT',
    allowedRoles: [ROLES.STUDENT, ROLES.ADMIN],
    notifyRoles: [ROLES.ADMIN],
    notificationCategory: 'ENROLLMENT',
    notificationType: 'SUBJECT_EDITED',
  },
  STUDENT_SUBJECT_DELETE: {
    type: 'STUDENT_SUBJECT_DELETE',
    allowedRoles: [ROLES.STUDENT, ROLES.ADMIN],
    notifyRoles: [ROLES.ADMIN],
    notificationCategory: 'ENROLLMENT',
    notificationType: 'SUBJECT_DELETED',
  },
  TEACHER_ASSIGN: {
    type: 'TEACHER_ASSIGN',
    allowedRoles: [ROLES.ADMIN],
    notifyRoles: [ROLES.STUDENT, ROLES.TEACHER],
    notificationCategory: 'ENROLLMENT',
    notificationType: 'TEACHER_ASSIGNED',
  },
} as const;

export type ActionType = keyof typeof ACTIONS;

/**
 * Validates if the given user roles have permission to perform an action.
 */
export const hasPermission = (userRoles: string[], action: ActionType): boolean => {
  if (!ACTIONS[action]) return false;
  return ACTIONS[action].allowedRoles.some(r => userRoles.includes(r));
};
