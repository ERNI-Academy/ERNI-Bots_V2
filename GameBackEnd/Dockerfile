# GameBackEnd (Flask API) as a container image. The build stage compiles
# psycopg2, which needs a compiler and libpq headers; the image keeps only libpq.
# Database setup runs separately (migrate.py), so the image only starts the server.
FROM python:3.14.10-slim-trixie AS build
RUN apt-get update \
 && apt-get install -y --no-install-recommends build-essential libpq-dev \
 && rm -rf /var/lib/apt/lists/*
COPY requirements.txt .
RUN python -m venv /venv && /venv/bin/pip install --no-cache-dir -r requirements.txt \
 && /venv/bin/pip uninstall -y pip

FROM python:3.14.10-slim-trixie
# Security updates newer than the base image, and no pip: the server doesn't need it.
RUN apt-get update \
 && apt-get upgrade -y \
 && apt-get install -y --no-install-recommends libpq5 \
 && rm -rf /var/lib/apt/lists/* \
 && python -m pip uninstall -y pip
COPY --from=build /venv /venv
WORKDIR /app
COPY . .
ENV PATH="/venv/bin:$PATH" PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
USER 10001
EXPOSE 8000
CMD ["gunicorn", "--no-control-socket", "--bind=0.0.0.0:8000", "--timeout", "600", "--workers", "2", "app:create_app()"]
