# Ansible — configuration management

Sets up both EC2 servers created by Terraform. Nothing is installed by hand.

| Role | Runs on | Does |
|---|---|---|
| `common` | all | apt packages, timezone, `deploy` user, hostname |
| `docker` | all | Docker Engine + Compose plugin, log rotation, docker group |
| `app` | app | AWS CLI, `.env` with generated DB passwords, production compose file, `deploy.sh`, starts the app + node_exporter + cAdvisor |
| `monitoring` | monitoring | Prometheus, Alertmanager, Grafana (dashboards and alerts provisioned from code) |

## Run (from AWS CloudShell, after `terraform apply`)

```bash
pip3 install --user ansible
cd devops-semester-project/ansible
ansible-galaxy collection install -r requirements.yml
ansible all -m ping
ansible-playbook site.yml
```

Terraform writes `inventory/hosts.ini` and the SSH key `keys/hackathon.pem`; both are git-ignored.
Database passwords are generated into `credentials/` (also git-ignored).

Re-deploy a specific build: `ansible-playbook deploy.yml -e image_tag=42`
