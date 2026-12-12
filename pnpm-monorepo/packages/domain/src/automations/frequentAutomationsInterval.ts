/**
 * The interval of the schedule of the `frequent-automations` Lambda function
 * (`schedule_expression` in `terraform/frequent-automations.tf`). The jobs of
 * the function and the texts of their notifications use it, thus change the
 * two values together.
 */
export const FREQUENT_AUTOMATIONS_INTERVAL_MINUTES = 15;
