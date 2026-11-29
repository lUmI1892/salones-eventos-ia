# Elianne Concierge AI

Asistente virtual interactivo por **voz en tiempo real** y **chat de texto** con interfaz dirigida por estado (*State-Driven UI*) para atención, cotización y exploración de salones de eventos.

## Características Principales

- **Atención multimodal en tiempo real:** Conversación por voz bidireccional (PCM16) con interrupción natural y chat de texto sincronizados sobre una misma sesión (`thread_id`).
- **State-Driven UI:** Cada consulta del usuario actualiza automáticamente la pantalla principal con vistas interactivas de salones, disponibilidad, paquetes, galerías o mapas.
- **Cotización y disponibilidad en vivo:** Integración directa con el backend de reservas (`RESERVATIONS_API_URL`) para consultar turnos libres, simular precios por cantidad de invitados y mostrar inclusiones reales.
- **Galerías por categoría y mapas:** Exploración de fotografías (`salon`, `materiales`, `decoracion`, `montaje`) con visor ampliado y mapas interactivos con Leaflet.
- **Búsqueda semántica (RAG):** Recuperación de políticas, reglamentos, detalles de salones, paquetes y feriados mediante embeddings en PostgreSQL + `pgvector`.

## Stack Tecnológico

- **Backend AI:** FastAPI, WebSockets, LangGraph (`AsyncPostgresSaver`), LangChain, `httpx`, Pydantic v2.
- **Modelos Generativos:** Gemini (`gemini-3.5-flash-lite` / `gemini-3.8-live` / `models/gemini-embedding-001`) con soporte configurable para OpenAI (`gpt-4.1-mini` / `gpt-realtime`).
- **Base de Datos:** PostgreSQL 16 + `pgvector`.
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Zustand, Framer Motion, Leaflet.

## Inicio Rápido

### 1. Base de datos (PostgreSQL + pgvector)

```bash
docker compose -f docker-compose.dev.yml up -d
```

### 2. Backend (`backend-ai`)

```bash
cd backend-ai
cp .env.example .env
# Configurar GEMINI_API_KEY (u OPENAI_API_KEY), AI_DATABASE_URL y RESERVATIONS_API_URL
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### 3. Frontend (`frontend`)

```bash
cd frontend
npm install
npm run dev
```

La aplicación quedará disponible en `http://localhost:5173` conectada al WebSocket `ws://localhost:8000/ws/session`.

## Verificación

```bash
# Pruebas del backend
backend-ai/.venv/bin/pytest backend-ai/tests/

# Compilación y chequeo de tipos del frontend
npm --prefix frontend run build
```
