# ── Security groups ───────────────────────────────────────────────────────────

# App server: website on port 80, SSH for Ansible, metrics only for the monitoring server
resource "aws_security_group" "app" {
  name        = "${var.project}-app-sg"
  description = "Hackathon app server"
  vpc_id      = aws_vpc.main.id
  tags        = { Name = "${var.project}-app-sg" }
}

resource "aws_vpc_security_group_ingress_rule" "app_http" {
  security_group_id = aws_security_group.app.id
  description       = "Website"
  cidr_ipv4         = "0.0.0.0/0"
  ip_protocol       = "tcp"
  from_port         = 80
  to_port           = 80
}

resource "aws_vpc_security_group_ingress_rule" "app_ssh" {
  security_group_id = aws_security_group.app.id
  description       = "SSH for Ansible"
  cidr_ipv4         = var.ssh_cidr
  ip_protocol       = "tcp"
  from_port         = 22
  to_port           = 22
}

# Backend /metrics (5000), node_exporter (9100) and cAdvisor (8080) — monitoring server only
resource "aws_vpc_security_group_ingress_rule" "app_metrics" {
  for_each = { backend = 5000, node_exporter = 9100, cadvisor = 8080 }

  security_group_id            = aws_security_group.app.id
  description                  = "Prometheus scrape: ${each.key}"
  referenced_security_group_id = aws_security_group.monitoring.id
  ip_protocol                  = "tcp"
  from_port                    = each.value
  to_port                      = each.value
}

resource "aws_vpc_security_group_egress_rule" "app_all" {
  security_group_id = aws_security_group.app.id
  description       = "Outbound (packages, ECR, SSM)"
  cidr_ipv4         = "0.0.0.0/0"
  ip_protocol       = "-1"
}

# Monitoring server: Grafana (3000), Prometheus (9090), Alertmanager (9093), SSH
resource "aws_security_group" "monitoring" {
  name        = "${var.project}-monitoring-sg"
  description = "Prometheus and Grafana server"
  vpc_id      = aws_vpc.main.id
  tags        = { Name = "${var.project}-monitoring-sg" }
}

resource "aws_vpc_security_group_ingress_rule" "monitoring_ui" {
  for_each = { grafana = 3000, prometheus = 9090, alertmanager = 9093 }

  security_group_id = aws_security_group.monitoring.id
  description       = each.key
  cidr_ipv4         = var.admin_cidr
  ip_protocol       = "tcp"
  from_port         = each.value
  to_port           = each.value
}

resource "aws_vpc_security_group_ingress_rule" "monitoring_ssh" {
  security_group_id = aws_security_group.monitoring.id
  description       = "SSH for Ansible"
  cidr_ipv4         = var.ssh_cidr
  ip_protocol       = "tcp"
  from_port         = 22
  to_port           = 22
}

resource "aws_vpc_security_group_egress_rule" "monitoring_all" {
  security_group_id = aws_security_group.monitoring.id
  description       = "Outbound"
  cidr_ipv4         = "0.0.0.0/0"
  ip_protocol       = "-1"
}
