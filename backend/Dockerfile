FROM python:3.11-slim

WORKDIR /app

# Create a non-root user (required by Hugging Face Spaces and good practice)
RUN useradd -m -u 1000 user

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY --chown=user:user . /app

USER user
ENV HOME=/home/user \
    PATH=/home/user/.local/bin:$PATH \
    PYTHONUNBUFFERED=1

# Rebuild serving price model with the container's exact Python/NumPy/scikit-learn versions
RUN python train_models.py --serving-only

EXPOSE 7860
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "7860"]
