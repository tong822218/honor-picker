#!/usr/bin/expect -f
set timeout 30
spawn ssh -o StrictHostKeyChecking=no root@106.54.200.27 "mkdir -p /var/www/honor-picker"
expect "password:"
send "ltt087FY\r"
expect eof
