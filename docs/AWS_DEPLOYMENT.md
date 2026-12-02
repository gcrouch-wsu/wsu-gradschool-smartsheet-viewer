# AWS Deployment Runbook (EC2 + RDS + ALB + GitHub Actions)

This runbook documents the complete, click-by-click setup for deploying the **WSU Graduate School Portal** to AWS following WSU ITE's three-tier VPC architecture.

---

## Architecture Overview

```
Users (Browser)
   │  HTTPS :443 / HTTP :80
   ▼
ALB: alb-gradschoolportal        (public subnets — 0.0.0.0/0 -> igw-...)
   │  HTTP :3000
   ▼
EC2: gradschoolportal            (nat-egress subnet — 0.0.0.0/0 -> nat-..., no public IP)
   │  PostgreSQL :5432 (TLS)
   ▼
RDS PostgreSQL 16                (private subnets — no internet access)

GitHub Actions (OIDC) ──▶ AWS SSM SendCommand ──▶ EC2 (/opt/gradschoolportal/scripts/ec2-deploy.sh)
EC2 IAM Role          ──▶ AWS Secrets Manager ──▶ RDS username + password
```

| Component | Name / Path |
|---|---|
| **ALB** | `alb-gradschoolportal` (`public` subnets) |
| **Target Group** | `tg-gradschoolportal` (`HTTP :3000`) |
| **ALB Security Group** | `wsu-alb-gradschoolportal` |
| **EC2 Instance** | `gradschoolportal` (Amazon Linux 2023, `t3.small`, 30 GiB `gp3`, `nat-egress` subnet) |
| **EC2 Security Group** | `default` |
| **RDS Security Group** | `wsu-rds-gradschoolportal` |
| **EC2 IAM Role** | `GradSchoolPortalEC2Role` |
| **GitHub Deploy IAM Role** | `GradSchoolPortalGitHubDeploy` |
| **App Directory (EC2)** | `/opt/gradschoolportal` |
| **Env File (EC2)** | `/etc/gradschoolportal.env` (`chmod 600`) |
| **systemd Unit (EC2)** | `/etc/systemd/system/gradschoolportal.service` |

---

## Part A — Create the EC2 IAM Role (one-time)

1. Go to **AWS Console → IAM → Roles → Create role**.
2. **Trusted entity type:** `AWS service` → **Use case:** `EC2` → click **Next**.
3. Search and check **`AmazonSSMManagedInstanceCore`** → click **Next**.
4. **Role name:** `GradSchoolPortalEC2Role` → click **Create role**.
5. Open **`GradSchoolPortalEC2Role`** → **Permissions** tab → **Add permissions → Create inline policy → JSON**:
   - Paste the Secrets Manager policy (replace `<RDS_SECRET_ARN>` with your RDS secret's **Secret ARN** from **Secrets Manager → Secret details**):
     ```json
     {
       "Version": "2012-10-17",
       "Statement": [
         {
           "Sid": "Statement1",
           "Effect": "Allow",
           "Action": ["secretsmanager:GetSecretValue"],
           "Resource": ["<RDS_SECRET_ARN>"]
         }
       ]
     }
     ```
   - Click **Next** → **Policy name:** `SecretsManagerReadRDS` → **Create policy**.
6. Add a second inline policy (**Add permissions → Create inline policy → JSON**) so **SSM Session Manager** works with WSU's CloudWatch logging and KMS encryption preferences:
   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Effect": "Allow",
         "Action": [
           "logs:CreateLogStream",
           "logs:PutLogEvents",
           "logs:DescribeLogGroups",
           "logs:DescribeLogStreams"
         ],
         "Resource": ["*"]
       },
       {
         "Effect": "Allow",
         "Action": [
           "kms:Decrypt",
           "kms:GenerateDataKey"
         ],
         "Resource": ["*"]
       }
     ]
   }
   ```
   - Click **Next** → **Policy name:** `SSMSessionLoggingAndKMS` → **Create policy**.

---

## Part B — Configure Security Groups

### 1. ALB Security Group (`wsu-alb-gradschoolportal`)
1. Go to **EC2 → Security Groups → Create security group**.
2. **Name:** `wsu-alb-gradschoolportal`, **VPC:** your VPC.
3. **Inbound rules:**
   - **HTTP (`80`)** → Source: `0.0.0.0/0`
   - **HTTPS (`443`)** → Source: `0.0.0.0/0`
4. **Outbound rules:**
   - **Custom TCP (`3000`)** → Destination: your **`default`** security group (`sg-...`).
5. Click **Create security group**.

### 2. RDS Security Group (`wsu-rds-gradschoolportal`)
1. Go to **EC2 → Security Groups → Create security group**.
2. **Name:** `wsu-rds-gradschoolportal`, **VPC:** your VPC.
3. **Inbound rules:**
   - **PostgreSQL (`5432`)** → Source: your **`default`** security group (`sg-...`).
4. **Outbound rules:** Remove all rules (RDS does not need outbound access).
5. Click **Create security group**.
6. Attach it to RDS: **RDS → Databases → your DB → Modify → Connectivity → Security group** → replace `default` with `wsu-rds-gradschoolportal` → **Continue → Apply immediately**.

### 3. EC2 Security Group (`default`)
1. Go to **EC2 → Security Groups** → select **`default`**.
2. **Inbound rules:**
   - **Custom TCP (`3000`)** → Source: **`wsu-alb-gradschoolportal`**
   - *(Remove any old `22`, `80`, or `443` inbound rules.)*
3. **Outbound rules:**
   - **HTTPS (`443`)** → `0.0.0.0/0` *(SSM, GitHub, npm, Smartsheet API)*
   - **HTTP (`80`)** → `0.0.0.0/0` *(dnf package updates)*
   - **DNS (UDP `53`)** → `0.0.0.0/0`
   - **DNS (TCP `53`)** → `0.0.0.0/0`
   - **PostgreSQL (`5432`)** → **`wsu-rds-gradschoolportal`**

---

## Part C — Launch EC2 Instance

1. Go to **EC2 → Instances → Launch instance**.
2. **Name:** `gradschoolportal`
3. **AMI:** Amazon Linux 2023 (64-bit x86)
4. **Instance type:** `t3.small` (2 vCPU, 2 GB RAM — required for `next build --webpack`)
5. **Key pair:** Select existing or proceed without a key pair (Session Manager is used for terminal access).
6. **Network settings → Edit:**
   - **VPC:** your VPC
   - **Subnet:** select a **`nat-egress`** subnet (verify its route table has `0.0.0.0/0 → nat-...`)
   - **Auto-assign public IP:** **Disable**
   - **Security group:** **`default`**
7. **Configure storage:** `30` GiB, **`gp3`** (`Delete on termination: Yes`).
8. **Advanced details → IAM instance profile:** **`GradSchoolPortalEC2Role`**.
9. Click **Launch instance**, then wait 2–3 minutes for `2/2 checks passed`.
10. Copy the **Instance ID** (`i-...`) — you will need it for GitHub Secrets in Part F.

---

## Part D — Bootstrap the EC2 Instance

1. Go to **EC2 → Instances → `gradschoolportal` → Connect → Session Manager → Connect**.
2. **Install `git` and Node.js 24:**
   ```bash
   cd ~
   sudo dnf update -y
   sudo dnf install -y git

   curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash
   source ~/.bashrc
   nvm install 24
   nvm alias default 24

   sudo ln -sf "$(which node)" /usr/local/bin/node
   sudo ln -sf "$(which npm)" /usr/local/bin/npm
   sudo ln -sf "$(which npx)" /usr/local/bin/npx
   node --version   # should print v24.x.x
   ```
3. **Clone the repository:**
   ```bash
   sudo mkdir -p /opt/gradschoolportal
   sudo chown -R $(whoami):$(whoami) /opt/gradschoolportal
   git clone https://github.com/gcrouch-wsu/wsu-gradschool-smartsheet-viewer.git /opt/gradschoolportal
   cd /opt/gradschoolportal
   git checkout main   # or feat/busola/refactor_workflow
   ```
4. **Download the AWS RDS TLS certificate bundle:**
   ```bash
   sudo curl -sSL https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem \
     -o /etc/pki/tls/certs/rds-global-bundle.pem
   ```
5. **Create `/etc/gradschoolportal.env`** *(get `DB_HOST` from **RDS → Connectivity & security → Endpoint** and `DB_NAME` from **RDS → Configuration → DB name**)*:
   ```bash
   sudo tee /etc/gradschoolportal.env << EOF
   AWS_REGION=us-west-2
   DB_SECRET_ID=<RDS_SECRET_ARN>
   DB_HOST=<RDS_ENDPOINT>
   DB_NAME=<DB_NAME>
   NODE_EXTRA_CA_CERTS=/etc/pki/tls/certs/rds-global-bundle.pem
   SMARTSHEET_API_TOKEN=<SMARTSHEET_TOKEN>
   SMARTSHEETS_VIEW_ADMIN_USERNAME=<ADMIN_USER>
   SMARTSHEETS_VIEW_ADMIN_PASSWORD=<ADMIN_PASSWORD>
   SMARTSHEETS_VIEW_ADMIN_SESSION_SECRET=$(openssl rand -hex 32)
   CONTRIBUTOR_SESSION_SECRET=$(openssl rand -hex 32)
   SMARTSHEETS_VIEW_TRUST_PROXY_HEADERS=true
   PORT=3000
   NODE_ENV=production
   EOF
   sudo chmod 600 /etc/gradschoolportal.env
   ```
6. **Install and enable the systemd service:**
   ```bash
   sudo cp /opt/gradschoolportal/deploy/gradschool-viewer.service \
     /etc/systemd/system/gradschoolportal.service
   sudo systemctl daemon-reload
   sudo systemctl enable gradschoolportal
   ```
7. **Set ownership for SSM deploys, build, migrate, and start:**
   ```bash
   sudo chown -R root:root /opt/gradschoolportal
   cd /opt/gradschoolportal
   sudo npm ci --include=dev
   sudo npm run build
   sudo bash -c 'set -a && source /etc/gradschoolportal.env && bash scripts/with-db-secret.sh npm run migrate'
   sudo systemctl start gradschoolportal
   sudo systemctl status gradschoolportal
   curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3000   # should print 200
   ```

---

## Part E — Create the Application Load Balancer (ALB)

1. **Create Target Group:**
   - Go to **EC2 → Target Groups → Create target group**.
   - **Target type:** `Instances`, **Name:** `tg-gradschoolportal`
   - **Protocol / Port:** `HTTP` / `3000`, **VPC:** your VPC
   - **Health checks:** Path `/` → **Advanced health check settings → Success codes:** `200-399`
   - Click **Next** → check **`gradschoolportal`** → **Include as pending below** → **Create target group**.
2. **Create ALB:**
   - Go to **EC2 → Load Balancers → Create load balancer → Application Load Balancer**.
   - **Name:** `wsu-gradschool-portal`, **Scheme:** `Internet-facing`
   - **Network mapping:** your VPC, check **both `public` subnets** (`0.0.0.0/0 → igw-...`)
   - **Security groups:** select **`wsu-alb-gradschoolportal`** (uncheck `default`)
   - **Listeners and routing:** `HTTP : 80` → Forward to **`tg-gradschoolportal`**
   - Click **Create load balancer**.
3. Wait ~3 minutes until **State: Active** and target status is **Healthy**, then open `http://<ALB_DNS_NAME>` in your browser.

---

## Part F — GitHub Actions OIDC Auto-Deploy

1. **Add GitHub OIDC Identity Provider (if not already present):**
   - **IAM → Identity providers → Add provider → OpenID Connect**
   - **Provider URL:** `https://token.actions.githubusercontent.com`
   - **Audience:** `sts.amazonaws.com`
   - Uncheck *Configure trusted identity propagation* → **Add provider**.
2. **Create Deploy Role (`GradSchoolPortalGitHubDeploy`):**
   - Click **`token.actions.githubusercontent.com`** → **Assign role → Create a new role → Next**
   - **Organization:** `gcrouch-wsu`, **Repository:** `wsu-gradschool-smartsheet-viewer`, **Branch:** `*`
   - **Next → Next → Role name:** `GradSchoolPortalGitHubDeploy` → **Create role**.
   - Open **`GradSchoolPortalGitHubDeploy` → Trust relationships → Edit trust policy** and verify there are no spaces before `:*`:
     ```json
     {
       "Version": "2012-10-17",
       "Statement": [
         {
           "Effect": "Allow",
           "Principal": {
             "Federated": "arn:aws:iam::<YOUR_ACCOUNT_ID>:oidc-provider/token.actions.githubusercontent.com"
           },
           "Action": "sts:AssumeRoleWithWebIdentity",
           "Condition": {
             "StringEquals": {
               "token.actions.githubusercontent.com:aud": "sts.amazonaws.com"
             },
             "StringLike": {
               "token.actions.githubusercontent.com:sub": "repo:gcrouch-wsu/wsu-gradschool-smartsheet-viewer:*"
             }
           }
         }
       ]
     }
     ```
   - Open **Permissions → Add permissions → Create inline policy → JSON**, paste below, name it `SSMDeployAccess`:
     ```json
     {
       "Version": "2012-10-17",
       "Statement": [
         {
           "Effect": "Allow",
           "Action": [
             "ssm:SendCommand",
             "ssm:GetCommandInvocation"
           ],
           "Resource": ["*"]
         }
       ]
     }
     ```
3. **Add GitHub Repository Secrets** (**Settings → Secrets and variables → Actions → New repository secret**):
   - `AWS_DEPLOY_ROLE_ARN`: ARN of `GradSchoolPortalGitHubDeploy`
   - `AWS_REGION`: `us-west-2`
   - `EC2_INSTANCE_ID`: `i-...` (your `gradschoolportal` Instance ID)

---

## Part G — Go-Live: Custom Domain, HTTPS & Okta

1. Point your WSU subdomain (CNAME/Alias) to `alb-gradschoolportal`'s DNS name.
2. Request an SSL certificate in **AWS Certificate Manager (ACM)** (`us-west-2`).
3. On `alb-gradschoolportal`, add an **HTTPS : 443** listener using the ACM certificate → forward to `tg-gradschoolportal`, and update **HTTP : 80** to redirect to HTTPS `443`.
4. Add to `/etc/gradschoolportal.env` on EC2 and restart:
   ```ini
   SMARTSHEETS_VIEW_PUBLIC_BASE_URL=https://<your-domain>
   OKTA_ISSUER=https://login.wsu.edu
   OKTA_CLIENT_ID=<client-id>
   OKTA_CLIENT_SECRET=<client-secret>
   ```
   ```bash
   sudo systemctl restart gradschoolportal
   ```

---

## Common Operations

| Task | Command (EC2 Session Manager) |
|---|---|
| Check status | `sudo systemctl status gradschoolportal` |
| Live logs | `sudo journalctl -u gradschoolportal -f` |
| Restart app | `sudo systemctl restart gradschoolportal` |
| Run migrations | `cd /opt/gradschoolportal && sudo bash -c 'set -a && source /etc/gradschoolportal.env && bash scripts/with-db-secret.sh npm run migrate'` |
| Edit env vars | `sudo nano /etc/gradschoolportal.env` (then restart) |
