# Terraform lab, part 1 (Baqir Rashid, FA23-BCS-153): one EC2 instance created and destroyed with Terraform
terraform {
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }
}

provider "aws" {
  region = "ap-southeast-2" # Asia Pacific (Sydney)
}

# Latest Ubuntu Server 24.04 LTS image published by Canonical
data "aws_ami" "ubuntu" {
  most_recent = true
  owners      = ["099720109477"]
  filter {
    name   = "name"
    values = ["ubuntu/images/hvm-ssd-gp3/ubuntu-noble-24.04-amd64-server-*"]
  }
}

resource "aws_instance" "my_ec2" {
  ami           = data.aws_ami.ubuntu.id
  instance_type = "t3.micro"

  tags = {
    Name  = "Terraform-EC2-Baqir"
    Owner = "Baqir Rashid FA23-BCS-153"
  }
}

output "instance_id" {
  value = aws_instance.my_ec2.id
}
