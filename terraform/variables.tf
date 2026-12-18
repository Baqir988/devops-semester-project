variable "aws_region" {
  description = "AWS region for every resource"
  type        = string
  default     = "ap-southeast-2"
}

variable "project" {
  description = "Name prefix and Project tag"
  type        = string
  default     = "hackathon"
}

variable "vpc_cidr" {
  description = "CIDR block of the VPC"
  type        = string
  default     = "10.20.0.0/16"
}

variable "app_instance_type" {
  description = "EC2 size for the app server (frontend + backend + MySQL containers)"
  type        = string
  default     = "t3.small"
}

variable "monitoring_instance_type" {
  description = "EC2 size for the separate monitoring server (Prometheus + Grafana)"
  type        = string
  default     = "t3.small"
}

variable "ssh_cidr" {
  description = "Who may SSH to the servers (Ansible). Narrow this to your IP if you can."
  type        = string
  default     = "0.0.0.0/0"
}

variable "admin_cidr" {
  description = "Who may open Grafana / Prometheus"
  type        = string
  default     = "0.0.0.0/0"
}

variable "github_repo" {
  description = "GitHub repository allowed to deploy through OIDC (owner/name)"
  type        = string
  default     = "Baqir988/devops-semester-project"
}

variable "create_github_oidc_provider" {
  description = "Set false if the account already has the token.actions.githubusercontent.com provider"
  type        = bool
  default     = true
}

variable "enable_ecs" {
  description = "Run the app on ECS Fargate as well (turn on for the demo, off to save money)"
  type        = bool
  default     = false
}

variable "budget_limit_usd" {
  description = "Monthly budget that triggers e-mail alerts"
  type        = number
  default     = 20
}

variable "alert_email" {
  description = "E-mail address for budget alerts (leave empty to skip the budget)"
  type        = string
  default     = ""
}
