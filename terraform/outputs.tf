output "aws_account_id" {
  value = data.aws_caller_identity.current.account_id
}

output "app_url" {
  description = "Website running on the EC2 app server"
  value       = "http://${aws_instance.app.public_ip}"
}

output "grafana_url" {
  value = "http://${aws_instance.monitoring.public_ip}:3000"
}

output "prometheus_url" {
  value = "http://${aws_instance.monitoring.public_ip}:9090"
}

output "app_instance_id" {
  value = aws_instance.app.id
}

output "ecr_repositories" {
  value = { for k, r in aws_ecr_repository.app : k => r.repository_url }
}

output "github_actions_role_arn" {
  description = "Put this in the GitHub repository variable AWS_ROLE_ARN"
  value       = aws_iam_role.github_actions.arn
}

output "ecs_cluster" {
  value = aws_ecs_cluster.main.name
}

output "ecs_public_ip_command" {
  description = "Run this to find the public IP of the ECS task"
  value       = "aws ecs list-tasks --cluster ${aws_ecs_cluster.main.name} --query 'taskArns[0]' --output text | xargs -I{} aws ecs describe-tasks --cluster ${aws_ecs_cluster.main.name} --tasks {} --query \"tasks[0].attachments[0].details[?name=='networkInterfaceId'].value\" --output text | xargs -I{} aws ec2 describe-network-interfaces --network-interface-ids {} --query 'NetworkInterfaces[0].Association.PublicIp' --output text"
}
