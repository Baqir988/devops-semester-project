# Terraform lab, part 2 (Baqir Rashid, FA23-BCS-153): a security group and a server for the
# 3-tier Hackathon app (Nginx frontend, Node.js API, MySQL), which then runs with Docker Compose.
terraform {
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }
}

provider "aws" {
  region = "ap-southeast-2"
}

data "aws_ami" "ubuntu" {
  most_recent = true
  owners      = ["099720109477"]
  filter {
    name   = "name"
    values = ["ubuntu/images/hvm-ssd-gp3/ubuntu-noble-24.04-amd64-server-*"]
  }
}

# SSH only from the AWS EC2 Instance Connect service (browser terminal), not the whole internet
data "aws_ec2_managed_prefix_list" "instance_connect" {
  name = "com.amazonaws.ap-southeast-2.ec2-instance-connect"
}

# Key pair from the control machine's own public key (ssh-keygen on the control instance)
resource "aws_key_pair" "lab_key" {
  key_name   = "terraform-lab-key-baqir"
  public_key = file(pathexpand("~/.ssh/id_ed25519.pub"))
  tags       = { Owner = "Baqir Rashid FA23-BCS-153" }
}

resource "aws_security_group" "app_sg" {
  name        = "three-tier-app-sg-baqir"
  description = "SSH (Instance Connect and VPC) and HTTP for the three-tier app"

  ingress {
    description     = "SSH from EC2 Instance Connect"
    from_port       = 22
    to_port         = 22
    protocol        = "tcp"
    prefix_list_ids = [data.aws_ec2_managed_prefix_list.instance_connect.id]
  }

  ingress {
    description = "SSH from the Terraform control machine (inside the default VPC)"
    from_port   = 22
    to_port     = 22
    protocol    = "tcp"
    cidr_blocks = ["172.31.0.0/16"]
  }

  ingress {
    description = "HTTP for the website"
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  egress {
    description = "All outbound traffic"
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = { Owner = "Baqir Rashid FA23-BCS-153" }
}

resource "aws_instance" "app_server" {
  ami                    = data.aws_ami.ubuntu.id
  instance_type          = "t3.small"
  key_name               = aws_key_pair.lab_key.key_name
  vpc_security_group_ids = [aws_security_group.app_sg.id]

  root_block_device {
    volume_size = 20
    volume_type = "gp3"
    encrypted   = true
  }

  metadata_options {
    http_tokens = "required" # IMDSv2 only
  }

  tags = {
    Name  = "ThreeTierAppServer-Baqir"
    Owner = "Baqir Rashid FA23-BCS-153"
  }
}

output "public_ip" {
  value = aws_instance.app_server.public_ip
}

output "private_ip" {
  value = aws_instance.app_server.private_ip
}

output "website" {
  value = "http://${aws_instance.app_server.public_ip}"
}
