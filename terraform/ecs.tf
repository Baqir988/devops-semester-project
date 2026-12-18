# ── ECS Fargate: the same three containers run as one task (demo only) ─────────
# Turn on with:  terraform apply -var enable_ecs=true
# Inside one Fargate task the containers share localhost, so the frontend
# proxies to localhost:5000 and the backend talks to MySQL on 127.0.0.1.

resource "aws_ecs_cluster" "main" {
  name = "${var.project}-cluster"

  setting {
    name  = "containerInsights"
    value = "disabled" # enabled costs extra
  }
}

resource "aws_cloudwatch_log_group" "ecs" {
  name              = "/ecs/${var.project}"
  retention_in_days = 3
}

resource "random_password" "ecs_db" {
  count   = 2
  length  = 20
  special = false
}

data "aws_iam_policy_document" "ecs_tasks_assume" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["ecs-tasks.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "ecs_execution" {
  name               = "${var.project}-ecs-execution"
  assume_role_policy = data.aws_iam_policy_document.ecs_tasks_assume.json
}

resource "aws_iam_role_policy_attachment" "ecs_execution" {
  role       = aws_iam_role.ecs_execution.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy"
}

resource "aws_security_group" "ecs" {
  name        = "${var.project}-ecs-sg"
  description = "ECS task: website on port 80"
  vpc_id      = aws_vpc.main.id
}

resource "aws_vpc_security_group_ingress_rule" "ecs_http" {
  security_group_id = aws_security_group.ecs.id
  description       = "Website"
  cidr_ipv4         = "0.0.0.0/0"
  ip_protocol       = "tcp"
  from_port         = 80
  to_port           = 80
}

resource "aws_vpc_security_group_egress_rule" "ecs_all" {
  security_group_id = aws_security_group.ecs.id
  description       = "Outbound (pull images from ECR)"
  cidr_ipv4         = "0.0.0.0/0"
  ip_protocol       = "-1"
}

locals {
  log_config = {
    logDriver = "awslogs"
    options   = {
      "awslogs-group"         = aws_cloudwatch_log_group.ecs.name
      "awslogs-region"        = var.aws_region
      "awslogs-stream-prefix" = "app"
    }
  }
}

resource "aws_ecs_task_definition" "app" {
  family                   = "${var.project}-app"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = 1024
  memory                   = 2048
  execution_role_arn       = aws_iam_role.ecs_execution.arn

  container_definitions = jsonencode([
    {
      name        = "mysql"
      image       = "public.ecr.aws/docker/library/mysql:8.4"
      essential   = true
      environment = [
        { name = "MYSQL_ROOT_PASSWORD", value = random_password.ecs_db[0].result },
        { name = "MYSQL_DATABASE", value = "hackathon" },
        { name = "MYSQL_USER", value = "hackathon" },
        { name = "MYSQL_PASSWORD", value = random_password.ecs_db[1].result },
      ]
      healthCheck = {
        command     = ["CMD-SHELL", "mysqladmin ping -h 127.0.0.1 -u hackathon -p$MYSQL_PASSWORD --silent"]
        interval    = 10
        timeout     = 5
        retries     = 10
        startPeriod = 60
      }
      logConfiguration = local.log_config
    },
    {
      name        = "backend"
      image       = "${aws_ecr_repository.app["backend"].repository_url}:latest"
      essential   = true
      dependsOn   = [{ containerName = "mysql", condition = "HEALTHY" }]
      environment = [
        { name = "DB_HOST", value = "127.0.0.1" },
        { name = "DB_USER", value = "hackathon" },
        { name = "DB_PASSWORD", value = random_password.ecs_db[1].result },
        { name = "DB_NAME", value = "hackathon" },
        { name = "PORT", value = "5000" },
      ]
      logConfiguration = local.log_config
    },
    {
      name             = "frontend"
      image            = "${aws_ecr_repository.app["frontend"].repository_url}:latest"
      essential        = true
      dependsOn        = [{ containerName = "backend", condition = "START" }]
      portMappings     = [{ containerPort = 80, protocol = "tcp" }]
      environment      = [{ name = "BACKEND_HOST", value = "localhost" }]
      logConfiguration = local.log_config
    },
  ])
}

resource "aws_ecs_service" "app" {
  count           = var.enable_ecs ? 1 : 0
  name            = "${var.project}-service"
  cluster         = aws_ecs_cluster.main.id
  task_definition = aws_ecs_task_definition.app.arn
  desired_count   = 1
  launch_type     = "FARGATE"

  network_configuration {
    subnets          = aws_subnet.public[*].id
    security_groups  = [aws_security_group.ecs.id]
    assign_public_ip = true
  }
}
