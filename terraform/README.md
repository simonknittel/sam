# Terraform

The infrastructure of SAM on Amazon Web Services: the Lambda functions with their triggers, the hosting of the builds of the Dogfight Trainer (the repository `care-bear-shooter`), and the monitoring and the security services of the account. It has only one environment, `test`, which is also production (see [Set up AWS](../docs/development/setup-test-and-production.md#5-set-up-aws)).

## Layout

- The root module has one `.tf` file for each concern (for example `midnight-automations.tf` and `budgets.tf`).
- `modules/scheduled-lambda`: a Lambda function that a schedule triggers.
- `modules/eventbridge-sqs-lambda`: a Lambda function that gets EventBridge events through an SQS queue.

Terraform makes each function with a placeholder and ignores later changes of its code, because a workflow deploys the code (see [Releases](../docs/development/releasing.md)).

## Usage

For the backend and the variables, see [Set up Terraform](../docs/development/setup-test-and-production.md#6-set-up-terraform).

The workflows terraform validate, terraform plan and terraform apply examine, plan and apply the changes. The workflow terraform apply has no approval, and it changes the live account: start the workflow terraform plan first.
