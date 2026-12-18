# Terraform — AWS infrastructure as code

Creates everything the project needs on AWS (region `ap-southeast-2`):

| File | Resources |
|---|---|
| `network.tf` | VPC, 2 public subnets, internet gateway, route table |
| `security.tf` | Security groups for the app server and the monitoring server |
| `ec2.tf` | SSH key pair, **app** EC2 + separate **monitoring** EC2 (Ubuntu 24.04), Ansible inventory |
| `ecr.tf` | ECR repositories `hackathon-frontend` and `hackathon-backend` |
| `iam.tf` | EC2 roles (SSM + ECR pull) and the GitHub Actions OIDC role (no access keys) |
| `ecs.tf` | ECS cluster + Fargate task (service only when `enable_ecs=true`) |
| `budget.tf` | Monthly budget with e-mail alerts |

## Run it from AWS CloudShell (no access keys needed)

```bash
# CloudShell already has your AWS login. Install Terraform once:
sudo dnf install -y dnf-plugins-core
sudo dnf config-manager --add-repo https://rpm.releases.hashicorp.com/AmazonLinux/hashicorp.repo
sudo dnf install -y terraform

git clone https://github.com/Baqir988/devops-semester-project.git
cd devops-semester-project/terraform
terraform init
terraform apply -var alert_email=you@example.com
```

`terraform output` prints the website, Grafana and Prometheus URLs and the role ARN for GitHub Actions.

**Clean up when finished** (stops all charges): `terraform destroy -var alert_email=you@example.com`
