## ADDED Requirements

### Requirement: Single-step AI receipt extraction

When a receipt image is selected, the system SHALL send the image and current period to `POST /api/v1/ai/extract-expense-from-image` with the user's Firebase ID token. The system SHALL show a single processing state and SHALL allow the user to cancel it.

#### Scenario: Successful receipt extraction
- **GIVEN** a signed-in user and a legible receipt image
- **WHEN** the image is processed
- **THEN** the system receives expense fields conforming to `CreateManualExpenseInput`
- **AND** opens the review form without persisting the expense

#### Scenario: Receipt reader unavailable
- **GIVEN** the AI server or backend is unreachable
- **WHEN** the user scans a receipt
- **THEN** the system reports that the receipt reader is unavailable
- **AND** keeps the selected image and offers retry and manual entry

#### Scenario: User cancels processing
- **GIVEN** a receipt is being processed
- **WHEN** the user selects «Cancelar»
- **THEN** the request is aborted and no expense is created

#### Scenario: Image without expense data
- **GIVEN** an image without identifiable expense data
- **WHEN** the backend returns `unextractable_expense`
- **THEN** the system offers another image or manual entry

## REMOVED Requirements

### Requirement: Optical Character Recognition and AI extraction
**Reason**: Replaced by a single authenticated request to a vision model.
**Migration**: See «Single-step AI receipt extraction».
