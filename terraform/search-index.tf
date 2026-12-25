module "search_index" {
  source = "./modules/scheduled-lambda"

  function_name         = "search-index"
  environment           = var.environment
  account_id            = data.aws_caller_identity.current.account_id
  timeout               = 120
  memory_size           = 1024
  environment_variables = var.search_index_environment_variables
  schedule_expression   = "rate(5 minutes)"
  event_bus             = data.aws_cloudwatch_event_bus.default
  runtime               = "nodejs26.x"
  parameters = [
    "/database/connection_string",
    "/meilisearch/index_key",
  ]
}
