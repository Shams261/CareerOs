export const reminderKey = (
  userId: string,
  type: string,
  entity: string,
  occurrence: string,
) => `${userId}:${type}:${entity}:${occurrence}`;
