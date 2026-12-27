# alpine is more secure
FROM nginx:stable-alpine@sha256:83cc137be6094da4a311e2882a048eb15d463ff06250f4c05dd611d27468bdce

ENV NGINX_APPLICATION_HOSTNAME application

COPY docker/httpd/vhost.conf /etc/nginx/templates/default.conf.template
COPY api/public/ /fleetbase/api/public/