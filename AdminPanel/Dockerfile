# AdminPanel (Flask admin API) as a container image. GameBackEnd's migrate.py
# sets up the shared database, so this image only starts the server.
FROM python:3.14.10-slim-trixie
WORKDIR /app
COPY requirements.txt .
# Security updates newer than the base image; pip goes once the dependencies are in.
RUN apt-get update \
 && apt-get upgrade -y \
 && rm -rf /var/lib/apt/lists/* \
 && pip install --no-cache-dir -r requirements.txt \
 && pip uninstall -y pip
COPY . .
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
USER 10001
EXPOSE 8000
CMD ["gunicorn", "--no-control-socket", "--bind=0.0.0.0:8000", "--timeout", "600", "--workers", "2", "app:create_app()"]
