# ── Container registry (images pushed by GitHub Actions) ──────────────────────
resource "aws_ecr_repository" "app" {
  for_each = toset(["frontend", "backend"])

  name                 = "${var.project}-${each.key}"
  image_tag_mutability = "MUTABLE" # "latest" is re-pointed on every release
  force_delete         = true      # lets `terraform destroy` clean up

  image_scanning_configuration {
    scan_on_push = true
  }

  encryption_configuration {
    encryption_type = "AES256"
  }
}

# Keep only the 10 newest images per repository (storage costs money)
resource "aws_ecr_lifecycle_policy" "app" {
  for_each   = aws_ecr_repository.app
  repository = each.value.name

  policy = jsonencode({
    rules = [{
      rulePriority = 1
      description  = "Keep last 10 images"
      selection    = {
        tagStatus   = "any"
        countType   = "imageCountMoreThan"
        countNumber = 10
      }
      action = { type = "expire" }
    }]
  })
}
