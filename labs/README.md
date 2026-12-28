# Lab assignments (Baqir Rashid, FA23-BCS-153)

| Lab | Folder | What it does |
|---|---|---|
| Selenium + Jenkins on EC2 | `selenium-lab/` | Jenkins (configured as code) on an Ubuntu EC2 server pulls this repo, builds the 3-tier app, deploys it with Docker Compose on port 80 and runs the Selenium tests in `tests/selenium` |
| Terraform | `terraform-lab/1-ec2`, `terraform-lab/2-three-tier` | Part 1 creates and destroys one EC2 instance; part 2 creates a security group and a server where the app runs with Docker Compose |

Selenium lab server:

```bash
git clone https://github.com/Baqir988/devops-semester-project.git
sudo ./devops-semester-project/labs/selenium-lab/setup-jenkins.sh   # after installing Java, Docker and Jenkins
```

Terraform lab (on a control instance with an IAM role, no access keys):

```bash
cd labs/terraform-lab/1-ec2 && terraform init && terraform plan && terraform apply && terraform destroy -target=aws_instance.my_ec2
cd ../2-three-tier && terraform init && terraform apply && terraform output
```
