#!/usr/bin/expect -f
set timeout 30
spawn ssh -o StrictHostKeyChecking=no root@106.54.200.27 "echo 'SSH连接成功' && dnf install -y nginx"
expect {
    "password:" {
        send "ltt087FY\r"
        expect eof
    }
    eof
}
